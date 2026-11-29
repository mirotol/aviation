package com.miro.aviation;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class AviationApplicationTests {
	
	@Test
	void contextLoads() {
        // This test ensures the Spring context starts successfully.
    }

    @Test
    void mainMethodStartsApplication() {
        // This explicitly calls the main method to satisfy code coverage.
        // It's a "smoke test" for the entry point.
        // A random free port, so the test doesn't clash with a locally running backend on 8080.
        AviationApplication.main(new String[] {"--server.port=0"});
    }
}
