package com.grammind;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class GrammindApplication {
    public static void main(String[] args) {
        SpringApplication.run(GrammindApplication.class, args);
    }
}
