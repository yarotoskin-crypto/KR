CREATE TABLE users (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(60) NOT NULL CHECK (char_length(btrim(name)) >= 2),
  email varchar(254) NOT NULL UNIQUE,
  password_hash text NOT NULL
);

CREATE TABLE restaurants (
  id integer PRIMARY KEY,
  name text NOT NULL,
  cuisine text NOT NULL,
  location text NOT NULL,
  address text NOT NULL,
  description text NOT NULL
);

CREATE TABLE menu_items (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  restaurant_id integer NOT NULL REFERENCES restaurants(id),
  category text NOT NULL,
  name text NOT NULL,
  price integer NOT NULL CHECK (price > 0),
  UNIQUE (restaurant_id, name)
);

CREATE TABLE dining_tables (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  restaurant_id integer NOT NULL REFERENCES restaurants(id),
  number integer NOT NULL CHECK (number > 0),
  seats integer NOT NULL CHECK (seats BETWEEN 1 AND 8),
  zone text NOT NULL,
  UNIQUE (restaurant_id, number)
);

-- Все рестораны работают по времени Москвы. Начало каждого сеанса кратно двум часам.
CREATE TABLE bookings (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id),
  table_id integer NOT NULL REFERENCES dining_tables(id),
  starts_at timestamp NOT NULL CHECK (
    starts_at::time IN ('12:00','14:00','16:00','18:00','20:00','22:00')
  ),
  guests integer NOT NULL CHECK (guests BETWEEN 1 AND 8),
  note varchar(300) NOT NULL DEFAULT '',
  cancelled boolean NOT NULL DEFAULT false
);

-- Гарантия при одновременных запросах. Отмена сразу освобождает столик.
CREATE UNIQUE INDEX bookings_slot ON bookings (table_id, starts_at) WHERE NOT cancelled;
CREATE INDEX bookings_history ON bookings (user_id, starts_at DESC);

CREATE TABLE reviews (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  restaurant_id integer NOT NULL REFERENCES restaurants(id),
  user_id integer NOT NULL REFERENCES users(id),
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment varchar(600) NOT NULL CHECK (char_length(btrim(comment)) >= 3),
  UNIQUE (restaurant_id, user_id)
);
