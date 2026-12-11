package com.example.ticketreservation.controller;

import com.example.ticketreservation.dto.StatsResponse;
import com.example.ticketreservation.dto.UserResponse;
import com.example.ticketreservation.dto.UserUpdateRequest;
import org.springframework.security.core.Authentication;
import com.example.ticketreservation.service.AdminService;
import com.example.ticketreservation.service.AuthService;

import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;

import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AdminService adminService;
    private final AuthService authService;

    public AdminController(
            AdminService adminService,
            AuthService authService) {

        this.adminService = adminService;
        this.authService = authService;
    }

    @GetMapping("/users")
    public ResponseEntity<List<UserResponse>> getAllUsers() {

        return ResponseEntity.ok(
                authService.getAllUsers()
        );
    }

    @GetMapping("/stats")
    public ResponseEntity<StatsResponse> getStatistics() {

        return ResponseEntity.ok(
                adminService.getStatistics()
        );
    }

    @PutMapping("/users/{id}")
    
    @PreAuthorize("hasRole('ADMIN')")
    public UserResponse updateUser(@PathVariable String id, @RequestBody UserUpdateRequest request) {
    
        return authService.updateUser(id, request);
}


    @DeleteMapping("/users/{id}")
    
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteUser(@PathVariable String id, Authentication authentication) {
    authService.deleteUser(id, authentication.getName());
    
        return ResponseEntity.noContent().build();
    
    }
}