package com.example.ticketreservation.dto;

import com.example.ticketreservation.model.Role;

public record UserUpdateRequest(
        String fullName,
        Role role,
        String password
) {}