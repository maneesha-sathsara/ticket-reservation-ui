package com.example.ticketreservation.service;

import com.example.ticketreservation.dto.*;
import com.example.ticketreservation.exception.ApiException;
import com.example.ticketreservation.model.AppUser;
import com.example.ticketreservation.model.ReservationStatus;
import com.example.ticketreservation.model.Role;
import com.example.ticketreservation.repository.ReservationRepository;
import com.example.ticketreservation.repository.UserRepository;
import com.example.ticketreservation.security.JwtService;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final ReservationRepository reservationRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;

    public AuthService(
            UserRepository userRepository,
            ReservationRepository reservationRepository,
            PasswordEncoder passwordEncoder,
            AuthenticationManager authenticationManager,
            JwtService jwtService) {

        this.userRepository = userRepository;
        this.reservationRepository = reservationRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
    }

    public UserResponse updateUser(String id, UserUpdateRequest req) {
        AppUser user = userRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("User not found"));

        if (req.fullName() != null && !req.fullName().isBlank()) {
            user.setFullName(req.fullName().trim());
        }
        if (req.role() != null) {
            user.setRole(req.role());
        }
        if (req.password() != null && !req.password().isBlank()) {
            user.setPassword(passwordEncoder.encode(req.password()));
        }

        AppUser saved = userRepository.save(user);
        return toUserResponse(saved);
    }

    public void deleteUser(String id, String currentAdminUsername) {
        AppUser user = userRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("User not found"));

        if (user.getUsername().equals(currentAdminUsername)) {
            throw ApiException.conflict("You cannot delete your own admin account");
        }
        if (reservationRepository.existsByCustomerUsernameAndStatus(user.getUsername(), ReservationStatus.CONFIRMED)) {
            throw ApiException.conflict("Cannot delete user with active confirmed reservations");
        }
        userRepository.delete(user);
    }

    public UserResponse register(
            RegisterRequest request,
            Authentication authentication) {

        if (userRepository.existsByUsername(request.username())) {
            throw ApiException.conflict("Username already exists");
        }

        Role requestedRole = request.role();

        if (requestedRole != Role.CUSTOMER) {

            if (authentication == null
                    || !authentication.isAuthenticated()
                    || !authentication.getAuthorities().stream()
                    .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"))) {

                throw ApiException.forbidden(
                        "Only ADMIN can create ADMIN or ORGANIZER accounts"
                );
            }
        }

        AppUser user = new AppUser(
                request.username(),
                passwordEncoder.encode(request.password()),
                request.fullName(),
                requestedRole
        );

        AppUser savedUser = userRepository.save(user);

        return toUserResponse(savedUser);
    }

    public AuthResponse login(LoginRequest request) {

        Authentication authentication =
                authenticationManager.authenticate(
                        new UsernamePasswordAuthenticationToken(
                                request.username(),
                                request.password()
                        )
                );

        UserDetails userDetails =
                (UserDetails) authentication.getPrincipal();

        AppUser appUser = userRepository
                .findByUsername(userDetails.getUsername())
                .orElseThrow(() ->
                        ApiException.notFound("User not found")
                );

        String token = jwtService.generateToken(userDetails);

        return new AuthResponse(
                token,
                "Bearer",
                jwtService.getExpirationMs(),
                appUser.getUsername(),
                appUser.getFullName(),
                appUser.getRole().name()
        );
    }

    public UserResponse getCurrentUser(String username) {

        AppUser user = userRepository.findByUsername(username)
                .orElseThrow(() ->
                        ApiException.notFound("User not found")
                );

        return toUserResponse(user);
    }

    public List<UserResponse> getAllUsers() {

        return userRepository.findAll()
                .stream()
                .map(this::toUserResponse)
                .toList();
    }

    private UserResponse toUserResponse(AppUser user) {

        return new UserResponse(
                user.getId(),
                user.getUsername(),
                user.getFullName(),
                user.getRole().name()
        );
    }
}