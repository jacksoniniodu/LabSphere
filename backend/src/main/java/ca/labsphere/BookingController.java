package ca.labsphere;

import jakarta.servlet.http.HttpServletRequest;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.DataClassRowMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static ca.labsphere.Models.*;

@RestController
@RequestMapping("/api")
class BookingController {
    private final JdbcTemplate db;
    private final SessionAccess access;

    BookingController(JdbcTemplate db, SessionAccess access) {
        this.db = db;
        this.access = access;
    }

    @GetMapping("/desk")
    Desk desk(HttpServletRequest req) {
        String role = access.role(req);
        boolean guest = role.equals("guest");
        var equipment = db.query("select * from equipment order by id", new DataClassRowMapper<>(Equipment.class));
        var bookings = db.query("select * from booking where ? = false order by starts_at desc, id desc",
                (r,n) -> new Booking(r.getLong("id"),r.getInt("equipment_id"),r.getTimestamp("starts_at").toInstant(),
                        r.getTimestamp("ends_at").toInstant(),r.getString("purpose"),r.getString("status"),r.getString("researcher")),guest);
        var occupied = db.query("select * from booking where status='approved' and ends_at > now() order by starts_at",
                (r,n) -> new Occupancy(r.getInt("equipment_id"),r.getTimestamp("starts_at").toInstant(),r.getTimestamp("ends_at").toInstant()));
        var qualifications = db.query("select training,valid_until from qualification where ? = false order by training",
                new DataClassRowMapper<>(Qualification.class),guest);
        return new Desk(role,equipment,bookings,occupied,qualifications,false);
    }

    @PostMapping("/login")
    void login(@RequestBody Login form,HttpServletRequest req) { access.login(form,req); }
    @PostMapping("/logout")
    void logout(@RequestBody Map<String,Object> body,HttpServletRequest req) { access.logout(req); }

    private Equipment lockEquipment(int id) {
        return db.query("select * from equipment where id=? for update",new DataClassRowMapper<>(Equipment.class),id)
                .stream().findFirst().orElseThrow(() -> error(HttpStatus.NOT_FOUND,"Equipment was not found."));
    }
    private static ResponseStatusException error(HttpStatus status,String detail) { return new ResponseStatusException(status,detail); }

    @PostMapping("/bookings")
    @Transactional
    void request(@RequestBody Request form,HttpServletRequest req) {
        access.require(req,"researcher");
        if(form.startsAt()==null || form.endsAt()==null || !form.startsAt().isAfter(Instant.now())
                || !form.endsAt().isAfter(form.startsAt()) || form.purpose()==null || form.purpose().isBlank() || form.purpose().length()>500)
            throw error(HttpStatus.BAD_REQUEST,"Choose a future time slot and enter a purpose (1–500 characters).");
        if(lockEquipment(form.equipmentId()).maintenance()) throw error(HttpStatus.CONFLICT,"This instrument is under maintenance.");
        db.update("insert into booking(equipment_id,researcher,starts_at,ends_at,purpose,status) values (?,'researcher',?,?,?,'pending')",
                form.equipmentId(),Timestamp.from(form.startsAt()),Timestamp.from(form.endsAt()),form.purpose().strip());
    }

    @PostMapping("/bookings/{id}/decision")
    @Transactional
    void decide(@PathVariable long id,@RequestBody Decision form,HttpServletRequest req) {
        access.require(req,"manager");
        if(!"approved".equals(form.decision()) && !"declined".equals(form.decision())) throw error(HttpStatus.BAD_REQUEST,"Choose approve or decline.");
        var ids = db.queryForList("select equipment_id from booking where id=?",Integer.class,id);
        if(ids.isEmpty()) throw error(HttpStatus.NOT_FOUND,"Booking was not found.");
        Equipment unit=lockEquipment(ids.get(0));
        var booking=db.queryForMap("select * from booking where id=? for update",id);
        if(!"pending".equals(booking.get("status"))) throw error(HttpStatus.CONFLICT,"This request has already been reviewed.");
        if("approved".equals(form.decision())) {
            var start=(Timestamp)booking.get("starts_at");
            var end=(Timestamp)booking.get("ends_at");
            if(unit.maintenance() || !start.toInstant().isAfter(Instant.now())) throw error(HttpStatus.CONFLICT,"The instrument or requested start time is unavailable.");
            boolean qualified=Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from qualification where training=? and researcher=? and valid_until>=?)",
                    Boolean.class,unit.training(),booking.get("researcher"),end.toInstant().minusNanos(1).atZone(ZoneOffset.UTC).toLocalDate()));
            if(!qualified) throw error(HttpStatus.CONFLICT,"Required training must be valid for the full booking.");
            boolean conflict=Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from booking where equipment_id=? and status='approved' and starts_at<? and ends_at>?)",
                    Boolean.class,unit.id(),end,start));
            if(conflict) throw error(HttpStatus.CONFLICT,"An approved reservation overlaps that time slot.");
        }
        db.update("update booking set status=? where id=?",form.decision(),id);
    }

    @PostMapping("/training")
    @Transactional
    void train(@RequestBody Training form,HttpServletRequest req) {
        access.require(req,"manager");
        if(form.validUntil()==null) throw error(HttpStatus.BAD_REQUEST,"Select an expiry date.");
        var equipment=lockEquipment(form.equipmentId());
        db.update("insert into qualification(researcher,training,valid_until) values ('researcher',?,?) on conflict(researcher,training) do update set valid_until=excluded.valid_until",
                equipment.training(),form.validUntil());
    }

    @PostMapping("/equipment/{id}/maintenance")
    @Transactional
    void maintain(@PathVariable int id,@RequestBody Maintenance form,HttpServletRequest req) {
        access.require(req,"technician");
        if(form.active()==null || form.note()==null || form.note().length()>500 || form.active() && form.note().isBlank())
            throw error(HttpStatus.BAD_REQUEST,"Give a maintenance reason of up to 500 characters.");
        lockEquipment(id);
        db.update("update equipment set maintenance=?,maintenance_note=? where id=?",form.active(),form.note().strip(),id);
        if(form.active()) db.update("update booking set status='cancelled' where equipment_id=? and ends_at>now() and status in ('pending','approved')",id);
    }

    @ExceptionHandler(ResponseStatusException.class)
    org.springframework.http.ResponseEntity<?> reject(ResponseStatusException ex) {
        return org.springframework.http.ResponseEntity.status(ex.getStatusCode()).body(Map.of("detail",ex.getReason()));
    }
}
