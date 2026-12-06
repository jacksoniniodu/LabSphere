package ca.labsphere;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Component
class SessionAccess {
    private final Map<String, byte[]> passwords;

    SessionAccess(Environment env) {
        passwords = Stream.of("researcher", "manager", "technician").collect(Collectors.toUnmodifiableMap(
                role -> role,
                role -> {
                    String variable = "LAB_" + role.toUpperCase(Locale.ROOT) + "_PASSWORD";
                    String secret = env.getRequiredProperty(variable);
                    if (secret.isBlank() || secret.length() < 16) {
                        throw new IllegalArgumentException(variable + " must contain at least 16 characters.");
                    }
                    return secret.getBytes(StandardCharsets.UTF_8);
                }));
    }

    void login(Models.Login login, HttpServletRequest req) {
        if (login.role() == null || login.password() == null || !passwords.containsKey(login.role())
                || !MessageDigest.isEqual(passwords.get(login.role()), login.password().getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "The role or password is incorrect.");
        }
        logout(req);
        req.getSession(true).setAttribute("role", login.role());
    }

    void logout(HttpServletRequest req) {
        HttpSession session = req.getSession(false);
        if (session != null) session.invalidate();
    }

    String role(HttpServletRequest req) {
        HttpSession session = req.getSession(false);
        Object role = session == null ? null : session.getAttribute("role");
        return role instanceof String value ? value : "guest";
    }

    String require(HttpServletRequest req, String... allowed) {
        String role = role(req);
        if (Arrays.asList(allowed).contains(role)) return role;
        throw new ResponseStatusException(role.equals("guest") ? HttpStatus.UNAUTHORIZED : HttpStatus.FORBIDDEN,
                "Sign in with a role that can perform this action.");
    }
}
