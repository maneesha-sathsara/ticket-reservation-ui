package com.example.ticketreservation.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public record ReservationUpdateRequest(
        @Min(value = 1, message = "At least 1 seat is required")
        @Max(value = 10, message = "Maximum 10 seats allowed")
        int seats
) {}