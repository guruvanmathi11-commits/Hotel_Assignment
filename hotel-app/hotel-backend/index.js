const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

// Ensure uploads directory exists and serve uploaded hotel images
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname) || '.jpg';
        const safeBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
        cb(null, `${Date.now()}-${safeBase}${ext}`);
    },
});
const upload = multer({ storage });

// PostgreSQL connection
const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT
});

// Ensure required columns & sequences exist without altering existing records
async function ensureSchema() {
    await pool.query(`
        ALTER TABLE hotels
            ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '',
            ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION DEFAULT 13.0827,
            ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION DEFAULT 80.2707,
            ADD COLUMN IF NOT EXISTS image TEXT DEFAULT '/images/hotel1.jpg';
    `);

    const sequences = [
        { table: 'hotels', col: 'hotel_id', seq: 'hotels_hotel_id_seq' },
        { table: 'rooms', col: 'room_id', seq: 'rooms_room_id_seq' },
        { table: 'bookings', col: 'booking_id', seq: 'bookings_booking_id_seq' },
        { table: 'payments', col: 'payment_id', seq: 'payments_payment_id_seq' },
        { table: 'customers', col: 'customer_id', seq: 'customers_customer_id_seq' },
    ];

    for (const cfg of sequences) {
        await pool.query(`CREATE SEQUENCE IF NOT EXISTS ${cfg.seq}`);
        await pool.query(`ALTER TABLE ${cfg.table} ALTER COLUMN ${cfg.col} SET DEFAULT nextval('${cfg.seq}')`);
        await pool.query(`SELECT setval('${cfg.seq}', COALESCE((SELECT MAX(${cfg.col}) FROM ${cfg.table}), 0) + 1, false)`);
    }
}

const formatHotel = (row) => ({
    id: row.hotel_id,
    hotel_id: row.hotel_id,
    name: row.hotel_name,
    hotel_name: row.hotel_name,
    description: row.description || '',
    price: Number(row.price),
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : 13.0827,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : 80.2707,
    image: row.image || '/images/hotel1.jpg',
    location: row.location,
    phone: row.phone,
    rooms: Number(row.rooms),
});

const handleDbError = (res, error, fkMessage) => {
    if (error.code === '23503') {
        return res.status(409).json({ message: fkMessage || 'Record is referenced by other records.' });
    }
    return res.status(500).json({ message: error.message });
};

// Test backend
app.get('/', (_req, res) => {
    res.send('Hotel Booking Backend is Running!');
});

// Test database
app.get('/test-db', async (_req, res) => {
    try {
        const result = await pool.query('SELECT NOW()');
        res.json({
            message: 'Database connected successfully!',
            time: result.rows[0]
        });
    } catch (error) {
        res.status(500).json({
            message: 'Database connection failed',
            error: error.message
        });
    }
});

// Upload image endpoint
app.post('/upload', upload.single('image'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'No image file provided' });
    }
    res.status(201).json({
        imageUrl: `/uploads/${req.file.filename}`,
    });
});

// ================= HOTELS API (POSTGRESQL) =================

// GET hotels
app.get('/hotels', async (_req, res) => {
    try {
        const result = await pool.query('SELECT * FROM hotels ORDER BY hotel_id ASC');
        res.json(result.rows.map(formatHotel));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// GET single hotel with its rooms
app.get('/hotels/:id', async (req, res) => {
    try {
        const id = Number(req.params.id);
        const hotelResult = await pool.query('SELECT * FROM hotels WHERE hotel_id = $1', [id]);
        if (hotelResult.rows.length === 0) {
            return res.status(404).json({ message: 'Hotel not found' });
        }
        const roomsResult = await pool.query(
            'SELECT * FROM rooms WHERE hotel_id = $1 ORDER BY room_id ASC',
            [id]
        );
        res.json({
            ...formatHotel(hotelResult.rows[0]),
            roomList: roomsResult.rows.map((r) => ({ ...r, price: Number(r.price) })),
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST hotel
app.post('/hotels', async (req, res) => {
    try {
        const name = (req.body.name || req.body.hotel_name || '').trim();
        const location = (req.body.location || '').trim();
        const description = (req.body.description || '').trim();
        const price = Number(req.body.price);
        const latitude = req.body.latitude !== undefined && req.body.latitude !== '' ? Number(req.body.latitude) : 13.0827;
        const longitude = req.body.longitude !== undefined && req.body.longitude !== '' ? Number(req.body.longitude) : 80.2707;
        const image = req.body.image || '/images/hotel1.jpg';
        const phone = (req.body.phone || '9876543210').trim();
        const rooms = req.body.rooms !== undefined && req.body.rooms !== '' ? Number(req.body.rooms) : 10;

        if (!name || !location || Number.isNaN(price)) {
            return res.status(400).json({ message: 'Hotel name, location, and valid price are required.' });
        }

        const result = await pool.query(
            `INSERT INTO hotels (hotel_name, location, phone, rooms, price, description, latitude, longitude, image)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING *`,
            [name, location, phone, rooms, price, description, latitude, longitude, image]
        );

        res.status(201).json({
            message: 'Hotel added successfully',
            hotel: formatHotel(result.rows[0])
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// PUT hotel
app.put('/hotels/:id', async (req, res) => {
    try {
        const id = Number(req.params.id);
        const existing = await pool.query('SELECT * FROM hotels WHERE hotel_id = $1', [id]);
        if (existing.rows.length === 0) {
            return res.status(404).json({ message: 'Hotel not found' });
        }
        const curr = existing.rows[0];

        const name = (req.body.name || req.body.hotel_name || curr.hotel_name).trim();
        const location = (req.body.location || curr.location).trim();
        const description = req.body.description !== undefined ? req.body.description : curr.description;
        const price = req.body.price !== undefined && req.body.price !== '' ? Number(req.body.price) : Number(curr.price);
        const latitude = req.body.latitude !== undefined && req.body.latitude !== '' ? Number(req.body.latitude) : Number(curr.latitude);
        const longitude = req.body.longitude !== undefined && req.body.longitude !== '' ? Number(req.body.longitude) : Number(curr.longitude);
        const image = req.body.image || curr.image;
        const phone = req.body.phone !== undefined && req.body.phone !== '' ? String(req.body.phone).trim() : curr.phone;
        const rooms = req.body.rooms !== undefined && req.body.rooms !== '' ? Number(req.body.rooms) : Number(curr.rooms);

        const result = await pool.query(
            `UPDATE hotels
             SET hotel_name = $1,
                 location = $2,
                 phone = $3,
                 rooms = $4,
                 price = $5,
                 description = $6,
                 latitude = $7,
                 longitude = $8,
                 image = $9
             WHERE hotel_id = $10
             RETURNING *`,
            [name, location, phone, rooms, price, description, latitude, longitude, image, id]
        );

        res.json({
            message: 'Hotel updated successfully',
            hotel: formatHotel(result.rows[0])
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// DELETE hotel
app.delete('/hotels/:id', async (req, res) => {
    try {
        const id = Number(req.params.id);
        const result = await pool.query('DELETE FROM hotels WHERE hotel_id = $1 RETURNING *', [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Hotel not found' });
        }

        res.json({
            message: 'Hotel deleted successfully',
            hotel: formatHotel(result.rows[0])
        });
    } catch (error) {
        handleDbError(res, error, 'Cannot delete this hotel because it still has rooms assigned.');
    }
});

// ================= ROOMS API =================

// GET rooms (optional ?hotel_id=)
app.get('/rooms', async (req, res) => {
    try {
        const { hotel_id } = req.query;
        const query = hotel_id
            ? `SELECT r.*, h.hotel_name, h.location
               FROM rooms r
               JOIN hotels h ON r.hotel_id = h.hotel_id
               WHERE r.hotel_id = $1
               ORDER BY r.room_id ASC`
            : `SELECT r.*, h.hotel_name, h.location
               FROM rooms r
               JOIN hotels h ON r.hotel_id = h.hotel_id
               ORDER BY r.room_id ASC`;
        const params = hotel_id ? [Number(hotel_id)] : [];
        const result = await pool.query(query, params);
        res.json(result.rows.map((r) => ({ ...r, price: Number(r.price) })));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST room
app.post('/rooms', async (req, res) => {
    try {
        const { hotel_id, room_number, room_type, price, status } = req.body;
        if (!hotel_id || !room_number || !room_type || price === undefined) {
            return res.status(400).json({ message: 'Hotel, room number, room type, and price are required.' });
        }

        const result = await pool.query(
            `INSERT INTO rooms (hotel_id, room_number, room_type, price, status)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [Number(hotel_id), String(room_number).trim(), String(room_type).trim(), Number(price), status || 'Available']
        );

        const joined = await pool.query(
            `SELECT r.*, h.hotel_name, h.location
             FROM rooms r JOIN hotels h ON r.hotel_id = h.hotel_id
             WHERE r.room_id = $1`,
            [result.rows[0].room_id]
        );
        res.status(201).json({ ...joined.rows[0], price: Number(joined.rows[0].price) });
    } catch (error) {
        handleDbError(res, error, 'Selected hotel does not exist.');
    }
});

// PUT room
app.put('/rooms/:id', async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { hotel_id, room_number, room_type, price, status } = req.body;

        const result = await pool.query(
            `UPDATE rooms
             SET hotel_id = $1,
                 room_number = $2,
                 room_type = $3,
                 price = $4,
                 status = $5
             WHERE room_id = $6
             RETURNING *`,
            [Number(hotel_id), String(room_number).trim(), String(room_type).trim(), Number(price), status || 'Available', id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Room not found' });
        }

        const joined = await pool.query(
            `SELECT r.*, h.hotel_name, h.location
             FROM rooms r JOIN hotels h ON r.hotel_id = h.hotel_id
             WHERE r.room_id = $1`,
            [id]
        );
        res.json({ ...joined.rows[0], price: Number(joined.rows[0].price) });
    } catch (error) {
        handleDbError(res, error, 'Selected hotel does not exist.');
    }
});

// DELETE room
app.delete('/rooms/:id', async (req, res) => {
    try {
        const id = Number(req.params.id);
        const result = await pool.query('DELETE FROM rooms WHERE room_id = $1 RETURNING *', [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Room not found' });
        }
        res.json({ message: 'Room deleted successfully', room: result.rows[0] });
    } catch (error) {
        handleDbError(res, error, 'Cannot delete this room because it has bookings.');
    }
});

// ================= CUSTOMERS API =================

// GET customers
app.get('/customers', async (_req, res) => {
    try {
        const result = await pool.query('SELECT * FROM customers ORDER BY customer_id ASC');
        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST customer
app.post('/customers', async (req, res) => {
    try {
        const { customer_name, email, phone, address } = req.body;
        if (!customer_name || !email || !phone || !address) {
            return res.status(400).json({ message: 'All customer fields are required.' });
        }

        const result = await pool.query(
            `INSERT INTO customers
            (customer_name, email, phone, address)
            VALUES ($1, $2, $3, $4) RETURNING *`,
            [customer_name.trim(), email.trim(), phone.trim(), address.trim()]
        );

        res.status(201).json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// PUT customer
app.put('/customers/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { customer_name, email, phone, address } = req.body;

        const result = await pool.query(
            `UPDATE customers
             SET customer_name = $1,
                 email = $2,
                 phone = $3,
                 address = $4
             WHERE customer_id = $5
             RETURNING *`,
            [customer_name, email, phone, address, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Customer not found' });
        }

        res.json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// DELETE customer
app.delete('/customers/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const result = await pool.query(
            'DELETE FROM customers WHERE customer_id = $1 RETURNING *',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Customer not found' });
        }

        res.json({
            message: 'Customer deleted successfully',
            customer: result.rows[0]
        });
    } catch (error) {
        handleDbError(res, error, 'Cannot delete customer because they have existing bookings.');
    }
});

// ================= BOOKINGS API =================

const BOOKING_SELECT = `
    SELECT b.booking_id, b.customer_id, b.room_id, b.check_in, b.check_out, b.booking_status,
           c.customer_name, c.email AS customer_email, c.phone AS customer_phone,
           r.room_number, r.room_type, r.price AS room_price, r.hotel_id,
           h.hotel_name, h.location AS hotel_location,
           p.payment_id, p.amount AS payment_amount, p.payment_method, p.payment_date
    FROM bookings b
    JOIN customers c ON b.customer_id = c.customer_id
    JOIN rooms r ON b.room_id = r.room_id
    JOIN hotels h ON r.hotel_id = h.hotel_id
    LEFT JOIN payments p ON p.booking_id = b.booking_id
`;

// GET bookings
app.get('/bookings', async (_req, res) => {
    try {
        const result = await pool.query(`${BOOKING_SELECT} ORDER BY b.booking_id DESC`);
        res.json(result.rows.map((row) => ({
            ...row,
            room_price: Number(row.room_price),
            payment_amount: row.payment_amount !== null ? Number(row.payment_amount) : null,
        })));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// POST booking (optionally creates payment in the same transaction)
app.post('/bookings', async (req, res) => {
    const client = await pool.connect();
    try {
        const {
            customer_id,
            room_id,
            check_in,
            check_out,
            booking_status = 'Confirmed',
            payment_method,
            amount,
        } = req.body;

        if (!customer_id || !room_id || !check_in || !check_out) {
            return res.status(400).json({ message: 'Customer, room, check-in, and check-out dates are required.' });
        }

        const inDate = new Date(check_in);
        const outDate = new Date(check_out);
        if (Number.isNaN(inDate.getTime()) || Number.isNaN(outDate.getTime()) || outDate <= inDate) {
            return res.status(400).json({ message: 'Check-out date must be after check-in date.' });
        }

        await client.query('BEGIN');

        const roomRes = await client.query('SELECT * FROM rooms WHERE room_id = $1', [Number(room_id)]);
        if (roomRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ message: 'Room not found' });
        }

        const bookingRes = await client.query(
            `INSERT INTO bookings (customer_id, room_id, check_in, check_out, booking_status)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [Number(customer_id), Number(room_id), check_in, check_out, booking_status]
        );
        const booking = bookingRes.rows[0];

        if (booking_status === 'Confirmed') {
            await client.query("UPDATE rooms SET status = 'Booked' WHERE room_id = $1", [Number(room_id)]);
        }

        if (payment_method) {
            const nights = Math.max(1, Math.round((outDate - inDate) / (1000 * 60 * 60 * 24)));
            const computedAmount = amount !== undefined && amount !== ''
                ? Number(amount)
                : nights * Number(roomRes.rows[0].price);

            await client.query(
                `INSERT INTO payments (booking_id, amount, payment_date, payment_method)
                 VALUES ($1, $2, CURRENT_DATE, $3)`,
                [booking.booking_id, computedAmount, payment_method]
            );
        }

        await client.query('COMMIT');

        const fullRes = await pool.query(`${BOOKING_SELECT} WHERE b.booking_id = $1`, [booking.booking_id]);
        const row = fullRes.rows[0];
        res.status(201).json({
            ...row,
            room_price: Number(row.room_price),
            payment_amount: row.payment_amount !== null ? Number(row.payment_amount) : null,
        });
    } catch (error) {
        await client.query('ROLLBACK');
        handleDbError(res, error, 'Invalid customer or room reference.');
    } finally {
        client.release();
    }
});

// PUT booking (update status or dates)
app.put('/bookings/:id', async (req, res) => {
    const client = await pool.connect();
    try {
        const id = Number(req.params.id);
        const { booking_status, check_in, check_out } = req.body;

        await client.query('BEGIN');

        const existing = await client.query('SELECT * FROM bookings WHERE booking_id = $1', [id]);
        if (existing.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ message: 'Booking not found' });
        }

        const curr = existing.rows[0];
        const nextStatus = booking_status || curr.booking_status;
        const nextIn = check_in || curr.check_in;
        const nextOut = check_out || curr.check_out;

        await client.query(
            `UPDATE bookings
             SET booking_status = $1, check_in = $2, check_out = $3
             WHERE booking_id = $4`,
            [nextStatus, nextIn, nextOut, id]
        );

        const nextRoomStatus = nextStatus === 'Confirmed' ? 'Booked' : 'Available';
        await client.query('UPDATE rooms SET status = $1 WHERE room_id = $2', [nextRoomStatus, curr.room_id]);

        await client.query('COMMIT');

        const fullRes = await pool.query(`${BOOKING_SELECT} WHERE b.booking_id = $1`, [id]);
        const row = fullRes.rows[0];
        res.json({
            ...row,
            room_price: Number(row.room_price),
            payment_amount: row.payment_amount !== null ? Number(row.payment_amount) : null,
        });
    } catch (error) {
        await client.query('ROLLBACK');
        res.status(500).json({ message: error.message });
    } finally {
        client.release();
    }
});

// DELETE booking
app.delete('/bookings/:id', async (req, res) => {
    const client = await pool.connect();
    try {
        const id = Number(req.params.id);
        await client.query('BEGIN');

        const existing = await client.query('SELECT * FROM bookings WHERE booking_id = $1', [id]);
        if (existing.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ message: 'Booking not found' });
        }

        await client.query('DELETE FROM payments WHERE booking_id = $1', [id]);
        await client.query('DELETE FROM bookings WHERE booking_id = $1', [id]);
        await client.query("UPDATE rooms SET status = 'Available' WHERE room_id = $1", [existing.rows[0].room_id]);

        await client.query('COMMIT');
        res.json({ message: 'Booking deleted successfully' });
    } catch (error) {
        await client.query('ROLLBACK');
        res.status(500).json({ message: error.message });
    } finally {
        client.release();
    }
});

// ================= PAYMENTS API =================

app.get('/payments', async (_req, res) => {
    try {
        const result = await pool.query(`
            SELECT p.*, b.check_in, b.check_out, b.booking_status,
                   c.customer_name, r.room_number, h.hotel_name
            FROM payments p
            JOIN bookings b ON p.booking_id = b.booking_id
            JOIN customers c ON b.customer_id = c.customer_id
            JOIN rooms r ON b.room_id = r.room_id
            JOIN hotels h ON r.hotel_id = h.hotel_id
            ORDER BY p.payment_id DESC
        `);
        res.json(result.rows.map((row) => ({ ...row, amount: Number(row.amount) })));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.post('/payments', async (req, res) => {
    try {
        const { booking_id, amount, payment_date, payment_method } = req.body;
        if (!booking_id || amount === undefined || !payment_method) {
            return res.status(400).json({ message: 'Booking ID, amount, and payment method are required.' });
        }
        const result = await pool.query(
            `INSERT INTO payments (booking_id, amount, payment_date, payment_method)
             VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4)
             RETURNING *`,
            [Number(booking_id), Number(amount), payment_date || null, payment_method]
        );
        res.status(201).json({ ...result.rows[0], amount: Number(result.rows[0].amount) });
    } catch (error) {
        handleDbError(res, error, 'Referenced booking does not exist.');
    }
});

app.delete('/payments/:id', async (req, res) => {
    try {
        const id = Number(req.params.id);
        const result = await pool.query('DELETE FROM payments WHERE payment_id = $1 RETURNING *', [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Payment not found' });
        }
        res.json({ message: 'Payment deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ================= START SERVER =================

const PORT = process.env.PORT || 5000;

ensureSchema()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
        });
    })
    .catch((err) => {
        console.error('Failed to initialize database schema:', err);
        process.exit(1);
    });
