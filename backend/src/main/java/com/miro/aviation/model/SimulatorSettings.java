package com.miro.aviation.model;

/**
 * How the simulator is set up, reported in its snapshots so the cockpit's control bar can show it
 * (after a reload too). Recorded flights have none.
 *
 * @param wind the wind setting the aircraft is flying in
 */
public record SimulatorSettings(WindSetting wind) {}
