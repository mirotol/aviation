import React, { useEffect, useRef, useState, ReactNode, useCallback } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { SIM_STARTS, SimStart, WebSocketContext } from './WebSocketContext';
import { setSnapshot } from '../avionics/telemetry';
import { notifyChannelReset, setCommandSender } from '../avionics/link';

interface WebSocketProviderProps {
  children: ReactNode;
}

const RECONNECT_INTERVAL = 5000;

export const WebSocketProvider = ({ children }: WebSocketProviderProps) => {
  const [isConnected, setIsConnected] = useState(false);
  const [activeProvider, setActiveProvider] = useState<'simulated' | 'recorded'>('simulated');
  const [selectedFlight, setSelectedFlight] = useState<string | null>(null);
  const [reconnectCountdown, setReconnectCountdown] = useState<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [speed, setSpeedState] = useState(1.0);
  const [simStart, setSimStart] = useState<SimStart>('airborne');

  const clientRef = useRef<Client | null>(null);
  const timerRef = useRef<number | null>(null);

  // Keep track of current state in refs
  const stateRef = useRef({ isPaused, speed, activeProvider, selectedFlight, simStart });
  useEffect(() => {
    stateRef.current = { isPaused, speed, activeProvider, selectedFlight, simStart };
  }, [isPaused, speed, activeProvider, selectedFlight, simStart]);

  const startCountdown = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    let seconds = RECONNECT_INTERVAL / 1000;
    setReconnectCountdown(seconds);

    timerRef.current = window.setInterval(() => {
      seconds -= 1;
      if (seconds <= 0) {
        seconds = RECONNECT_INTERVAL / 1000;
      }
      setReconnectCountdown(seconds);
    }, 1000);
  };

  const stopCountdown = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setReconnectCountdown(null);
  };

  useEffect(() => {
    const client = new Client({
      webSocketFactory: () => new SockJS('/ws'),
      reconnectDelay: RECONNECT_INTERVAL,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,
      onConnect: () => {
        setIsConnected(true);
        stopCountdown();
        setCommandSender((destination, body) => {
          if (!client.connected) return false;
          client.publish({ destination, body: JSON.stringify(body) });
          return true;
        });

        client.subscribe('/user/queue/flightData', (message) => {
          setSnapshot(JSON.parse(message.body));
        });

        // Initial sync on connection
        const current = stateRef.current;
        client.publish({
          destination: '/app/switchProvider',
          body: JSON.stringify({
            type: current.activeProvider,
            fileName: current.selectedFlight,
            start: SIM_STARTS[current.simStart],
          }),
        });
        client.publish({
          destination: '/app/pause',
          body: JSON.stringify({ paused: current.isPaused }),
        });
        client.publish({
          destination: '/app/speed',
          body: JSON.stringify({ speed: current.speed }),
        });
        // The backend started a fresh provider for this session: resend autopilot targets etc.
        notifyChannelReset();
      },
      onDisconnect: () => {
        setIsConnected(false);
        setSnapshot(null);
        stopCountdown();
      },
      onWebSocketClose: () => {
        setIsConnected(false);
        setSnapshot(null);
        startCountdown();
      },
    });

    client.activate();
    clientRef.current = client;

    return () => {
      setCommandSender(null);
      client.deactivate();
      stopCountdown();
    };
    // The connection should stay open during provider switches.
  }, []);

  const publishProvider = useCallback(
    (provider: 'simulated' | 'recorded', fileName: string | undefined, start: SimStart) => {
      if (clientRef.current?.connected) {
        // Send everything in ONE payload to avoid race conditions
        clientRef.current.publish({
          destination: '/app/switchProvider',
          body: JSON.stringify({
            type: provider,
            fileName: fileName,
            start: provider === 'simulated' ? SIM_STARTS[start] : null,
            paused: stateRef.current.isPaused, // Use current UI state
            speed: stateRef.current.speed,
          }),
        });
        // A new provider starts with default state: resend autopilot targets etc.
        notifyChannelReset();
      }
    },
    []
  );

  const switchProvider = useCallback(
    (provider: 'simulated' | 'recorded', fileName?: string) => {
      publishProvider(provider, fileName, stateRef.current.simStart);
      setActiveProvider(provider);
      if (fileName) setSelectedFlight(fileName);
    },
    [publishProvider]
  );

  const restartSimulator = useCallback(
    (start: SimStart) => {
      stateRef.current = { ...stateRef.current, simStart: start };
      publishProvider('simulated', undefined, start);
      setSimStart(start);
      setActiveProvider('simulated');
    },
    [publishProvider]
  );

  const setPaused = useCallback((paused: boolean) => {
    setIsPaused(paused);
    if (clientRef.current?.connected) {
      clientRef.current.publish({
        destination: '/app/pause',
        body: JSON.stringify({ paused }),
      });
    }
  }, []);

  const setSpeed = useCallback((newSpeed: number) => {
    setSpeedState(newSpeed);
    if (clientRef.current?.connected) {
      clientRef.current.publish({
        destination: '/app/speed',
        body: JSON.stringify({ speed: newSpeed }),
      });
    }
  }, []);

  const seek = useCallback((percentage: number) => {
    if (clientRef.current?.connected) {
      clientRef.current.publish({
        destination: '/app/seek',
        body: JSON.stringify({ percentage }),
      });
    }
  }, []);

  return (
    <WebSocketContext.Provider
      value={{
        switchProvider,
        restartSimulator,
        simStart,
        setPaused,
        setSpeed,
        seek,
        isPaused,
        speed,
        isConnected,
        activeProvider,
        selectedFlight,
        reconnectCountdown,
      }}
    >
      {children}
    </WebSocketContext.Provider>
  );
};
