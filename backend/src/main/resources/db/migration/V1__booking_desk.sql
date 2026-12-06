CREATE TABLE equipment (
    id integer PRIMARY KEY,
    name text NOT NULL,
    category text NOT NULL,
    location text NOT NULL,
    training text NOT NULL,
    description text NOT NULL,
    maintenance boolean NOT NULL DEFAULT false,
    maintenance_note text NOT NULL DEFAULT ''
);
CREATE TABLE qualification (
    researcher text NOT NULL,
    training text NOT NULL,
    valid_until date NOT NULL,
    PRIMARY KEY (researcher, training)
);
CREATE TABLE booking (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    equipment_id integer NOT NULL REFERENCES equipment(id),
    researcher text NOT NULL,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    purpose text NOT NULL CHECK (length(purpose) BETWEEN 1 AND 500),
    status text NOT NULL CHECK (status IN ('pending','approved','declined','cancelled')),
    CHECK (ends_at > starts_at)
);
CREATE INDEX booking_schedule ON booking (equipment_id, status, starts_at, ends_at);
INSERT INTO equipment (id,name,category,location,training,description) VALUES
(1,'Fluorescence Microscope','Imaging','Optics Lab · B204','Fluorescence imaging','Inspect fluorescent samples and capture high-contrast images.'),
(2,'Universal Testing Machine','Materials','Materials Lab · A106','Mechanical testing','Measure how a material responds to tension and compression.'),
(3,'Environmental Chamber','Conditioning','Systems Lab · C112','Chamber operation','Run controlled temperature and humidity cycles on test specimens.');
INSERT INTO qualification (researcher,training,valid_until)
VALUES ('researcher','Fluorescence imaging', CURRENT_DATE + 365);
