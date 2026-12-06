package ca.labsphere;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

final class Models {
    private Models() {}

    record Equipment(int id, String name, String category, String location, String training,
                     String description, boolean maintenance, String maintenanceNote) {}
    record Booking(long id, int equipmentId, Instant startsAt, Instant endsAt, String purpose,
                   String status, String researcher) {}
    record Occupancy(int equipmentId, Instant startsAt, Instant endsAt) {}
    record Qualification(String training, LocalDate validUntil) {}
    record Desk(String role, List<Equipment> equipment, List<Booking> bookings,
                List<Occupancy> occupancy, List<Qualification> qualifications, boolean demoAccess) {}
    record Login(String role, String password) {}
    record Request(int equipmentId, Instant startsAt, Instant endsAt, String purpose) {}
    record Decision(String decision) {}
    record Maintenance(Boolean active, String note) {}
    record Training(int equipmentId, LocalDate validUntil) {}
}
