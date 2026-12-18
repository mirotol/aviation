package com.miro.aviation.controller;

import com.miro.aviation.model.AutopilotTargets;
import com.miro.aviation.model.ControlInputs;
import com.miro.aviation.model.FlightSnapshot;
import com.miro.aviation.model.WindSetting;
import com.miro.aviation.service.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.MessageHeaders;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Controller;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Controller
public class FlightDataWebSocketController {

    private static final Logger logger = LoggerFactory.getLogger(FlightDataWebSocketController.class);

    private final SimpMessagingTemplate messagingTemplate;
    private final ObjectProvider<SimulatedFlightDataProvider> simulatedProviderFactory;
    private final ObjectProvider<RecordedFlightDataProvider> recordedProviderFactory;

    private final Map<String, FlightDataProvider> userProviders = new ConcurrentHashMap<>();

    public FlightDataWebSocketController(SimpMessagingTemplate messagingTemplate,
                                         ObjectProvider<SimulatedFlightDataProvider> simulatedProviderFactory,
                                         ObjectProvider<RecordedFlightDataProvider> recordedProviderFactory) {
        this.messagingTemplate = messagingTemplate;
        this.simulatedProviderFactory = simulatedProviderFactory;
        this.recordedProviderFactory = recordedProviderFactory;
    }

    @Scheduled(fixedRate = 50)
    public void broadcastFlightData() {
        userProviders.forEach((sessionId, provider) -> {
            // 1. Advance the simulation/data state
            provider.tick();

            // 2. Get the data resulting from that tick
            FlightSnapshot snapshot = provider.getCurrentSnapshot();
            if (snapshot != null) {
                messagingTemplate.convertAndSendToUser(sessionId, "/queue/flightData", snapshot, createHeaders(sessionId));
            }
        });
    }

    @MessageMapping("/switchProvider")
    public void switchProvider(Map<String, Object> payload, SimpMessageHeaderAccessor headerAccessor) {
        String sessionId = headerAccessor.getSessionId();
        String providerType = (String) payload.get("type");
        String fileName = (String) payload.get("fileName");

        logger.info("Switching provider for session: {} to {} {}", 
                sessionId, providerType, (fileName != null ? "file: " + fileName : ""));

        FlightDataProvider provider;
        if ("recorded".equalsIgnoreCase(providerType)) {
            RecordedFlightDataProvider recordedProvider = recordedProviderFactory.getObject();
            String resourcePath = "/flights/" + (fileName != null ? fileName : "AY523_2025_12_28.csv");
            recordedProvider.initialize(resourcePath);
            provider = recordedProvider;
        } else {
            SimulatedFlightDataProvider simulated = simulatedProviderFactory.getObject();
            // {"start": {"airport": "EFHK", "runway": "04R"}} starts on that runway; airborne otherwise
            if (payload.get("start") instanceof Map<?, ?> start
                    && start.get("airport") instanceof String airport
                    && start.get("runway") instanceof String runway
                    && !simulated.startOnRunway(airport, runway)) {
                logger.warn("No runway {} at {}: starting airborne", runway, airport);
            }
            provider = simulated;
        }

        // Apply current UI state to the NEW provider BEFORE putting it in the map
        if (payload.containsKey("paused")) {
            provider.setPaused((Boolean) payload.get("paused"));
        }
        if (payload.containsKey("speed")) {
            // Handle both Integer and Double from JSON
            Number speed = (Number) payload.get("speed");
            provider.setSpeedMultiplier(speed.doubleValue());
        }

        userProviders.put(sessionId, provider);
    }

    /**
     * Autopilot targets from the cockpit. Only the simulator follows them; a recorded flight
     * plays back what actually happened and ignores them.
     */
    @MessageMapping("/autopilot")
    public void setAutopilotTargets(AutopilotTargets targets, SimpMessageHeaderAccessor headerAccessor) {
        if (userProviders.get(headerAccessor.getSessionId()) instanceof SteerableFlightDataProvider steerable) {
            steerable.setAutopilotTargets(targets);
        }
    }

    /**
     * The pilot's controls. Like the autopilot targets, only the simulator obeys them. A field
     * left out (null) is left as it was.
     */
    @MessageMapping("/controls")
    public void setControls(ControlInputs controls, SimpMessageHeaderAccessor headerAccessor) {
        if (userProviders.get(headerAccessor.getSessionId()) instanceof SteerableFlightDataProvider steerable) {
            if (controls.throttle() != null) steerable.setThrottle(controls.throttle());
            if (controls.brakes() != null) steerable.setBrakes(controls.brakes());
        }
    }

    /**
     * The simulator's wind, chosen in the control bar. Only the simulator has one: a recorded
     * flight already flew in its own. An invalid setting is ignored.
     */
    @MessageMapping("/wind")
    public void setWind(WindSetting wind, SimpMessageHeaderAccessor headerAccessor) {
        if (wind.isValid()
                && userProviders.get(headerAccessor.getSessionId()) instanceof SteerableFlightDataProvider steerable) {
            steerable.setWind(wind);
        }
    }

    @EventListener
    public void handleDisconnect(SessionDisconnectEvent event) {
        String sessionId = event.getSessionId();
        logger.info("Removing session: {}", sessionId);
        userProviders.remove(sessionId);
    }

    private MessageHeaders createHeaders(String sessionId) {
        SimpMessageHeaderAccessor headerAccessor = SimpMessageHeaderAccessor.create();
        headerAccessor.setSessionId(sessionId);
        headerAccessor.setLeaveMutable(true);
        return headerAccessor.getMessageHeaders();
    }

    @MessageMapping("/pause")
    public void setPaused(Map<String, Boolean> payload, SimpMessageHeaderAccessor headerAccessor) {
        String sessionId = headerAccessor.getSessionId();
        FlightDataProvider provider = userProviders.get(sessionId);
        if (provider != null) {
            provider.setPaused(payload.get("paused"));
        }
    }

    @MessageMapping("/speed")
    public void setSpeed(Map<String, Double> payload, SimpMessageHeaderAccessor headerAccessor) {
        String sessionId = headerAccessor.getSessionId();
        FlightDataProvider provider = userProviders.get(sessionId);
        if (provider != null) {
            provider.setSpeedMultiplier(payload.get("speed"));
        }
    }

    @MessageMapping("/seek")
    public void seek(Map<String, Double> payload, SimpMessageHeaderAccessor headerAccessor) {
        String sessionId = headerAccessor.getSessionId();
        if (userProviders.get(sessionId) instanceof SeekableFlightDataProvider seekable) {
            seekable.setSeek(payload.get("percentage"));
        }
    }
}
