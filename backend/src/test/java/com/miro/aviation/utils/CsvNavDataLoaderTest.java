package com.miro.aviation.utils;

import com.miro.aviation.model.ApproachProcedure;
import com.miro.aviation.model.Localizer;
import com.miro.aviation.model.MarkerBeacon;
import com.miro.aviation.model.NavPoint;
import com.miro.aviation.model.Runway;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class CsvNavDataLoaderTest {

    @Test
    void testLoadAirports_ValidData() {
        String csv = "\"ident\",\"type\",\"latitude_deg\",\"longitude_deg\"\n" +
                "\"EFHK\",\"large_airport\",\"60.3183\",\"24.9633\"\n" +
                "\"EFNU\",\"small_airport\",\"60.3339\",\"24.2964\"\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<NavPoint> airports = CsvNavDataLoader.loadAirports(is);

        assertEquals(2, airports.size());
        assertEquals("EFHK", airports.get(0).getIdentifier());
        assertEquals("large_airport", airports.get(0).getType());
        assertEquals(60.3183, airports.get(0).getLatitude(), 0.0001);
        assertEquals(24.9633, airports.get(0).getLongitude(), 0.0001);
    }

    @Test
    void testLoadAirports_SkipNonAirports() {
        String csv = "\"ident\",\"type\",\"latitude_deg\",\"longitude_deg\"\n" +
                "\"TEST1\",\"heliport\",\"10.0\",\"20.0\"\n" + // CsvNavDataLoader skips if type doesn't contain "airport"
                "\"TEST2\",\"closed\",\"10.0\",\"20.0\"\n" +
                "\"TEST3\",\"small_airport\",\"10.0\",\"20.0\"\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<NavPoint> airports = CsvNavDataLoader.loadAirports(is);

        assertEquals(1, airports.size());
        assertEquals("TEST3", airports.get(0).getIdentifier());
    }

    @Test
    void testLoadAirports_MalformedRows() {
        String csv = "\"ident\",\"type\",\"latitude_deg\",\"longitude_deg\"\n" +
                "\"EFHK\",\"large_airport\",\"60.3183\",\"24.9633\"\n" +
                "\"BAD\",\"small_airport\",\"not_a_number\",\"24.2964\"\n" +
                "\"GOOD\",\"small_airport\",\"61.0\",\"25.0\"\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<NavPoint> airports = CsvNavDataLoader.loadAirports(is);

        assertEquals(2, airports.size());
        assertEquals("EFHK", airports.get(0).getIdentifier());
        assertEquals("GOOD", airports.get(1).getIdentifier());
    }

    @Test
    void testLoadAirports_InvalidCoordinates() {
        String csv = "\"ident\",\"type\",\"latitude_deg\",\"longitude_deg\"\n" +
                "\"EFHK\",\"large_airport\",\"95.3183\",\"24.9633\"\n" + // Invalid latitude
                "\"EFNU\",\"small_airport\",\"60.3339\",\"190.2964\"\n"; // Invalid longitude
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<NavPoint> airports = CsvNavDataLoader.loadAirports(is);

        assertTrue(airports.isEmpty());
    }

    @Test
    void testLoadAirports_CommaDecimalSeparator() {
        String csv = "\"ident\",\"type\",\"latitude_deg\",\"longitude_deg\"\n" +
                "\"EFHK\",\"large_airport\",\"60,3183\",\"24,9633\"\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<NavPoint> airports = CsvNavDataLoader.loadAirports(is);

        assertEquals(1, airports.size());
        assertEquals(60.3183, airports.get(0).getLatitude(), 0.0001);
        assertEquals(24.9633, airports.get(0).getLongitude(), 0.0001);
    }

    @Test
    void testLoadAirports_WithExtendedFields() {
        String csv = "\"id\",\"ident\",\"type\",\"name\",\"latitude_deg\",\"longitude_deg\",\"elevation_ft\",\"icao_code\",\"iata_code\",\"gps_code\",\"local_code\"\n" +
                "\"12345\",\"EFHK\",\"large_airport\",\"Helsinki Vantaa Airport\",\"60.3183\",\"24.9633\",\"179\",\"EFHK\",\"HEL\",\"EFHK\",\"\"\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<NavPoint> airports = CsvNavDataLoader.loadAirports(is);

        assertEquals(1, airports.size());
        NavPoint airport = airports.get(0);
        assertEquals(12345L, airport.getId());
        assertEquals("EFHK", airport.getIdentifier());
        assertEquals("Helsinki Vantaa Airport", airport.getName());
        assertEquals(179, airport.getElevation());
        assertEquals("EFHK", airport.getIcaoCode());
        assertEquals("HEL", airport.getIataCode());
        assertEquals("EFHK", airport.getGpsCode());
    }

    @Test
    void testLoadRunways_ValidData() {
        String csv = "\"id\",\"airport_ref\",\"airport_ident\",\"length_ft\",\"width_ft\",\"surface\",\"lighted\",\"closed\",\"le_ident\",\"le_latitude_deg\",\"le_longitude_deg\",\"le_elevation_ft\",\"le_heading_degT\",\"le_displaced_threshold_ft\",\"he_ident\",\"he_latitude_deg\",\"he_longitude_deg\",\"he_elevation_ft\",\"he_heading_degT\",\"he_displaced_threshold_ft\"\n" +
                "\"12345\",\"6789\",\"EFHK\",\"10000\",\"150\",\"ASPH\",\"1\",\"0\",\"15\",\"60.317222\",\"24.963333\",\"179\",\"151.0\",\"0\",\"33\",\"60.331667\",\"24.976111\",\"179\",\"331.0\",\"0\"\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<Runway> runways = CsvNavDataLoader.loadRunways(is);

        assertEquals(1, runways.size());
        Runway runway = runways.get(0);
        assertEquals(12345L, runway.getId());
        assertEquals(6789L, runway.getAirportRef());
        assertEquals("EFHK", runway.getAirportIdent());
        assertEquals(10000, runway.getLengthFt());
        assertEquals(150, runway.getWidthFt());
        assertEquals("ASPH", runway.getSurface());
        assertTrue(runway.getLighted());
        assertFalse(runway.getClosed());
        assertEquals("15", runway.getLeIdent());
        assertEquals(60.317222, runway.getLeLatitude(), 0.0001);
        assertEquals("33", runway.getHeIdent());
        assertEquals(60.331667, runway.getHeLatitude(), 0.0001);
    }

    @Test
    void testLoadRunways_WithNullableFields() {
        String csv = "\"id\",\"airport_ref\",\"airport_ident\",\"length_ft\",\"width_ft\",\"surface\",\"lighted\",\"closed\",\"le_ident\",\"le_latitude_deg\",\"le_longitude_deg\",\"le_elevation_ft\",\"le_heading_degT\",\"le_displaced_threshold_ft\",\"he_ident\",\"he_latitude_deg\",\"he_longitude_deg\",\"he_elevation_ft\",\"he_heading_degT\",\"he_displaced_threshold_ft\"\n" +
                "\"12345\",\"6789\",\"EFHK\",\"10000\",\"150\",\"ASPH\",\"1\",\"0\",\"15\",\"\",\"\",\"\",\"\",\"\",\"33\",\"\",\"\",\"\",\"\",\"\"\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<Runway> runways = CsvNavDataLoader.loadRunways(is);

        assertEquals(1, runways.size());
        Runway runway = runways.get(0);
        assertEquals("15", runway.getLeIdent());
        assertNull(runway.getLeLatitude());
        assertNull(runway.getLeLongitude());
        assertNull(runway.getLeElevationFt());
    }

    @Test
    void testLoadNavaids_ValidData() {
        String csv = "\"id\",\"ident\",\"name\",\"type\",\"frequency_khz\",\"latitude_deg\",\"longitude_deg\",\"elevation_ft\",\"associated_airport\"\n" +
                "\"85050\",\"1A\",\"Williams Harbour\",\"NDB\",\"373\",\"52.558899\",\"-55.782200\",\"70\",\"CCA6\"\n" +
                "\"85052\",\"1CD\",\"Nanaimo\",\"DME\",\"111450\",\"49.057201\",\"-123.872002\",\"83\",\"CYCD\"\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<NavPoint> navaids = CsvNavDataLoader.loadNavaids(is);

        assertEquals(2, navaids.size());
        NavPoint navaid1 = navaids.get(0);
        assertEquals(85050L, navaid1.getId());
        assertEquals("1A", navaid1.getIdentifier());
        assertEquals("Williams Harbour", navaid1.getName());
        assertEquals("NDB", navaid1.getType());
        assertEquals(373, navaid1.getFrequencyKhz());
        assertEquals(52.558899, navaid1.getLatitude(), 0.0001);
        assertEquals(-55.782200, navaid1.getLongitude(), 0.0001);
        assertEquals(70, navaid1.getElevation());
        assertEquals("CCA6", navaid1.getAssociatedAirport());

        NavPoint navaid2 = navaids.get(1);
        assertEquals("DME", navaid2.getType());
        assertEquals("CYCD", navaid2.getAssociatedAirport());
    }

    @Test
    void testLoadNavaids_SkipMissingCoordinates() {
        String csv = "\"id\",\"ident\",\"name\",\"type\",\"frequency_khz\",\"latitude_deg\",\"longitude_deg\",\"elevation_ft\",\"associated_airport\"\n" +
                "\"85050\",\"1A\",\"Williams Harbour\",\"NDB\",\"373\",\"\",\"\",\"70\",\"CCA6\"\n" +
                "\"85052\",\"1CD\",\"Nanaimo\",\"DME\",\"111450\",\"49.057201\",\"-123.872002\",\"83\",\"CYCD\"\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<NavPoint> navaids = CsvNavDataLoader.loadNavaids(is);

        assertEquals(1, navaids.size());
        assertEquals("1CD", navaids.get(0).getIdentifier());
    }

    @Test
    void testLoadNavaids_InvalidCoordinates() {
        String csv = "\"id\",\"ident\",\"name\",\"type\",\"frequency_khz\",\"latitude_deg\",\"longitude_deg\",\"elevation_ft\",\"associated_airport\"\n" +
                "\"85050\",\"1A\",\"Williams Harbour\",\"NDB\",\"373\",\"95.0\",\"-55.782200\",\"70\",\"CCA6\"\n" + // Invalid lat
                "\"85052\",\"1CD\",\"Nanaimo\",\"DME\",\"111450\",\"49.057201\",\"-123.872002\",\"83\",\"CYCD\"\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<NavPoint> navaids = CsvNavDataLoader.loadNavaids(is);

        assertEquals(1, navaids.size());
        assertEquals("1CD", navaids.get(0).getIdentifier());
    }

    @Test
    void testLoadAirports_CityAndRegion() {
        String csv = "\"ident\",\"type\",\"latitude_deg\",\"longitude_deg\",\"iso_country\",\"iso_region\",\"municipality\"\n" +
                "\"KTOP\",\"medium_airport\",\"39.0699\",\"-95.6226\",\"US\",\"US-KS\",\"Topeka\"\n";
        NavPoint airport = CsvNavDataLoader.loadAirports(
            new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8))).get(0);
        assertEquals("Topeka", airport.getMunicipality());
        assertEquals("US-KS", airport.getRegion());
        assertEquals("US", airport.getCountry());
    }

    @Test
    void testLoadNavaids_ClassAndMagneticVariation() {
        String csv = "\"ident\",\"type\",\"frequency_khz\",\"latitude_deg\",\"longitude_deg\",\"iso_country\",\"magnetic_variation_deg\",\"usageType\"\n" +
                "\"TOP\",\"VORTAC\",\"117800\",\"39.137\",\"-95.549\",\"US\",\"5.001\",\"BOTH\"\n" +
                "\"XX\",\"VOR\",\"113000\",\"39.0\",\"-95.0\",\"US\",\"\",\"\"\n";
        List<NavPoint> navaids = CsvNavDataLoader.loadNavaids(
            new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8)));
        assertEquals(5.001, navaids.get(0).getMagneticVariation(), 1e-9);
        assertEquals("BOTH", navaids.get(0).getUsageType());
        assertEquals("US", navaids.get(0).getCountry());
        assertNull(navaids.get(1).getMagneticVariation());
    }

    @Test
    void testLoadLocalizers_WithAndWithoutGlideslope() {
        String csv = "airport,runway,ident,name,frequency_khz,latitude,longitude,elevation_ft,"
                + "course_true,course_width_deg,gs_latitude,gs_longitude,gs_elevation_ft,gs_angle_deg\n"
                + "EFRO,21,RO,ILS-cat-II,111700,66.551536,25.805108,632,217.135,3.65,"
                + "66.574461,25.845394,611,3.0\n"
                + "EFKT,16,KTL,LOC,108900,67.7,24.8,640,155.0,5.0,,,,\n"
                + "BAD,01,X,LOC,not_a_number,1,2,3,4,5,,,,\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<Localizer> localizers = CsvNavDataLoader.loadLocalizers(is);

        assertEquals(2, localizers.size());
        Localizer ro = localizers.get(0);
        assertEquals("RO", ro.ident());
        assertEquals(111700, ro.frequencyKhz());
        assertEquals(217.135, ro.courseTrue(), 1e-9);
        assertEquals(3.65, ro.courseWidthDeg(), 1e-9);
        assertNotNull(ro.glideslope());
        assertEquals(3.0, ro.glideslope().angleDeg(), 1e-9);
        assertEquals(611, ro.glideslope().elevationFt());
        assertNull(localizers.get(1).glideslope());
        assertNull(ro.dme(), "no DME columns, no DME");
    }

    @Test
    void testLoadLocalizers_WithDme() {
        String csv = "airport,runway,ident,name,frequency_khz,latitude,longitude,elevation_ft,"
                + "course_true,course_width_deg,gs_latitude,gs_longitude,gs_elevation_ft,gs_angle_deg,"
                + "dme_latitude,dme_longitude,dme_elevation_ft,dme_bias_nm\n"
                + "EFRO,21,RO,ILS-cat-II,111700,66.551536,25.805108,632,217.135,3.65,"
                + "66.574461,25.845394,611,3.0,66.574461,25.845394,673,0.1\n"
                + "EFKT,16,KTL,LOC,108900,67.7,24.8,640,155.0,5.0,,,,,,,,\n";
        List<Localizer> localizers = CsvNavDataLoader.loadLocalizers(
            new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8)));

        Localizer.Dme dme = localizers.get(0).dme();
        assertNotNull(dme);
        assertEquals(66.574461, dme.latitude(), 1e-9);
        assertEquals(673, dme.elevationFt());
        assertEquals(0.1, dme.biasNm(), 1e-9);
        assertNull(localizers.get(1).dme());
    }

    @Test
    void testLoadMarkers() {
        String csv = "type,airport,runway,latitude,longitude,elevation_ft,course_true\n"
                + "OM,EFHK,04R,60.268128,24.840044,179,47.477\n"
                + "MM,EFHK,04R,60.304025,24.920333,179,47.477\n"
                + "IM,BAD,01,not_a_number,1,2,3\n";
        List<MarkerBeacon> markers = CsvNavDataLoader.loadMarkers(
            new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8)));

        assertEquals(2, markers.size());
        MarkerBeacon om = markers.get(0);
        assertEquals("OM", om.type());
        assertEquals("EFHK", om.airport());
        assertEquals("04R", om.runway());
        assertEquals(60.268128, om.latitude(), 1e-9);
        assertEquals(179, om.elevationFt());
        assertEquals(47.477, om.courseTrue(), 1e-9);
    }

    @Test
    void testLoadNavaids_Dme() {
        String csv = "\"ident\",\"type\",\"frequency_khz\",\"latitude_deg\",\"longitude_deg\",\"dme_frequency_khz\",\"dme_latitude_deg\",\"dme_longitude_deg\",\"dme_elevation_ft\"\n" +
                "\"AMF\",\"NDB-DME\",\"403\",\"67.1068\",\"-157.858\",\"116100\",\"67.1062\",\"-157.857\",\"282\"\n" +
                "\"HAL\",\"VOR-DME\",\"115200\",\"61.8547\",\"24.8026\",\"115200\",\"\",\"\",\"\"\n" +
                "\"1A\",\"NDB\",\"373\",\"52.5589\",\"-55.7822\",\"\",\"\",\"\",\"\"\n";
        List<NavPoint> navaids = CsvNavDataLoader.loadNavaids(
            new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8)));

        assertEquals(116100, navaids.get(0).getDmeFrequencyKhz());
        assertEquals(67.1062, navaids.get(0).getDmeLatitude(), 1e-9);
        assertEquals(282, navaids.get(0).getDmeElevation());
        assertEquals(115200, navaids.get(1).getDmeFrequencyKhz());
        assertNull(navaids.get(1).getDmeLatitude(), "co-located DME");
        assertNull(navaids.get(2).getDmeFrequencyKhz());
    }

    @Test
    void testLoadApproaches_GroupsLegsIntoProcedures() {
        String csv = "airport,approach,runway,type,localizer_ident,frequency_khz,segment,fix,role,"
                + "latitude,longitude,altitude_ft,altitude_rule\n"
                + "EFRO,ILS Z 21,21,ILS,RO,111700,VEKIP,VEKIP,IAF,66.75,25.93,2500,AT_OR_ABOVE\n"
                + "EFRO,ILS Z 21,21,ILS,RO,111700,VEKIP,NIPAK,IF,66.70,26.10,2500,AT_OR_ABOVE\n"
                + "EFRO,ILS Z 21,21,ILS,RO,111700,FINAL,INSAR,FAF,66.64,25.98,2400,AT_OR_ABOVE\n"
                + "EFRO,ILS Z 21,21,ILS,RO,111700,FINAL,RO361,MAP,66.57,25.85,,\n"
                + "EFRO,ILS Z 21,21,ILS,RO,111700,MISSED,ROPOV,MAHP,66.42,25.55,2500,AT\n"
                + "EFHK,ILS 22L,22L,ILS,HK,110300,MISSED,HK2.5,,60.30,24.91,2000,AT_OR_ABOVE\n"
                + "EFHK,ILS 22L,22L,ILS,HK,110300,FINAL,TIXED,NOT_A_ROLE,60.4,25.1,3000,AT\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<ApproachProcedure> approaches = CsvNavDataLoader.loadApproaches(is);

        assertEquals(2, approaches.size());
        ApproachProcedure efro = approaches.get(0);
        assertEquals("ILS Z 21", efro.name());
        assertEquals("21", efro.runway());
        assertEquals("ILS", efro.type());
        assertEquals(111700, efro.frequencyKhz());
        assertEquals(1, efro.transitions().size());
        assertEquals("VEKIP", efro.transitions().get(0).name());
        assertEquals(ApproachProcedure.FixRole.IF, efro.transitions().get(0).legs().get(1).role());
        assertEquals(2, efro.finalLegs().size());
        ApproachProcedure.Leg faf = efro.finalLegs().get(0);
        assertEquals(2400, faf.altitudeFt());
        assertEquals(ApproachProcedure.AltitudeRule.AT_OR_ABOVE, faf.altitudeRule());
        assertNull(efro.finalLegs().get(1).altitudeRule());
        assertEquals(ApproachProcedure.AltitudeRule.AT, efro.missedLegs().get(0).altitudeRule());

        // A leg without a role is kept; the malformed row is skipped.
        ApproachProcedure efhk = approaches.get(1);
        assertNull(efhk.missedLegs().get(0).role());
        assertTrue(efhk.finalLegs().isEmpty());
    }

    @Test
    void testLoadApproaches_ReadsRnavServiceLevelAndFasData() {
        String csv = "airport,approach,runway,type,localizer_ident,frequency_khz,segment,fix,role,"
                + "latitude,longitude,altitude_ft,altitude_rule,service_level,glidepath_angle_deg,"
                + "tch_ft,ltp_latitude,ltp_longitude,ltp_elevation_ft,fpap_latitude,fpap_longitude,"
                + "course_width_m\n"
                + "EFRO,RNP 21,21,RNAV,,,NIPAK,NIPAK,IAF,66.70,26.10,2500,AT_OR_ABOVE,"
                + "LPV,3.00,52,66.5755,25.8509,610,66.5537,25.8093,105\n"
                + "EFRO,RNP 21,21,RNAV,,,FINAL,INSAR,FAF,66.64,25.98,2400,AT_OR_ABOVE,"
                + "LPV,3.00,52,66.5755,25.8509,610,66.5537,25.8093,105\n"
                + "EFRO,ILS Z 21,21,ILS,RO,111700,FINAL,INSAR,FAF,66.64,25.98,2400,AT_OR_ABOVE,"
                + ",,,,,,,,\n";
        InputStream is = new ByteArrayInputStream(csv.getBytes(StandardCharsets.UTF_8));

        List<ApproachProcedure> approaches = CsvNavDataLoader.loadApproaches(is);

        assertEquals(2, approaches.size());
        ApproachProcedure rnav = approaches.get(0);
        assertEquals("RNAV", rnav.type());
        assertNull(rnav.localizerIdent());
        assertNull(rnav.frequencyKhz());
        assertEquals("LPV", rnav.serviceLevel());
        ApproachProcedure.FinalApproachPath path = rnav.finalApproachPath();
        assertEquals(66.5755, path.ltpLatitude());
        assertEquals(25.8093, path.fpapLongitude());
        assertEquals(610, path.ltpElevationFt());
        assertEquals(3.0, path.glidepathAngleDeg());
        assertEquals(52, path.tchFt());
        assertEquals(105, path.courseWidthM());
        assertEquals(1, rnav.finalLegs().size());

        ApproachProcedure ils = approaches.get(1);
        assertNull(ils.serviceLevel());
        assertNull(ils.finalApproachPath());
        assertEquals(111700, ils.frequencyKhz());
    }
}
