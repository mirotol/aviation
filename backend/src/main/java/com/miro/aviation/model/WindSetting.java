package com.miro.aviation.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonIgnore;

/**
 * The simulator's wind, as chosen in the cockpit's control bar and sent as {@code /app/wind}. It
 * is reported back in every snapshot ({@link SimulatorSettings}) so the control bar shows what the
 * aircraft actually flies in. It is the setting, not the wind vector: the avionics work the wind
 * out from their own sensors, as the real G1000 does.
 *
 * @param preset    which wind
 * @param direction for {@link Preset#CUSTOM}, the direction it blows from, 0-360 degrees, in the
 *                  same reference as the heading; {@code null} for the presets
 * @param speed     for {@link Preset#CUSTOM}, knots, 0-{@value #MAX_SPEED_KT}; {@code null} for the
 *                  presets
 */
public record WindSetting(
        // A preset this backend doesn't know reads as null, so the setting is invalid and ignored
        @JsonFormat(with = JsonFormat.Feature.READ_UNKNOWN_ENUM_VALUES_AS_NULL) Preset preset,
        Double direction,
        Double speed) {

    public static final double MAX_SPEED_KT = 99;

    public enum Preset {
        /** No wind. */
        CALM,
        /** A light westerly that veers and strengthens with height. */
        LIGHT,
        /** A strong westerly that veers and strengthens with height. */
        STRONG,
        /** A light westerly under a strong one, with a sharp shear between them near 3,000 ft. */
        SHEAR,
        /** One direction and speed at all altitudes. */
        CUSTOM
    }

    public static WindSetting of(Preset preset) {
        return new WindSetting(preset, null, null);
    }

    public static WindSetting custom(double direction, double speed) {
        return new WindSetting(Preset.CUSTOM, direction, speed);
    }

    /** A preset, or a custom wind with a direction and speed within range. */
    @JsonIgnore
    public boolean isValid() {
        if (preset == null) return false;
        if (preset != Preset.CUSTOM) return true;
        return direction != null && speed != null
                && direction >= 0 && direction <= 360
                && speed >= 0 && speed <= MAX_SPEED_KT;
    }
}
