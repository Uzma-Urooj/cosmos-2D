require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const mongoose = require('mongoose');

const PORT = process.env.PORT || 4000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || '*';

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

// Simple health check
app.get('/health', (req, res) => {
	res.json({ ok: true });
});

app.get('/', (req, res) => {
	res.send("Cosmos Backend Running 🚀");
});
const server = http.createServer(app);

// Socket.IO with CORS
const io = new Server(server, {
	cors: {
		origin: CLIENT_ORIGIN,
		methods: ['GET', 'POST']
	}
});

// In-memory users store: socketId -> { socketId, userId, x, y }
const users = new Map();
const PROXIMITY_RADIUS = 100;

// MongoDB (User: { userId, createdAt })
const userSchema = new mongoose.Schema(
	{
		userId: { type: String, required: true, unique: true },
		createdAt: { type: Date, required: true, default: Date.now }
	},
	{ versionKey: false }
);
const UserModel = mongoose.model('User', userSchema);

function generateUserId() {
	return `user_${Math.random().toString(36).slice(2, 10)}`;
}

function getUsersArray() {
	return Array.from(users.values());
}

function broadcastUsers() {
	io.emit('users', getUsersArray());
}

function distanceSquared(a, b) {
	const dx = a.x - b.x;
	const dy = a.y - b.y;
	return dx * dx + dy * dy;
}

function computeNearbyFor(socketId) {
	const me = users.get(socketId);
	if (!me) return [];
	const out = [];
	const r2 = PROXIMITY_RADIUS * PROXIMITY_RADIUS;
	for (const [sid, u] of users.entries()) {
		if (sid === socketId) continue;
		if (distanceSquared(me, u) < r2) {
			out.push({ socketId: u.socketId, userId: u.userId, x: u.x, y: u.y });
		}
	}
	return out;
}

function emitNearby(socketId) {
	const socket = io.sockets.sockets.get(socketId);
	if (!socket) return;
	const nearby = computeNearbyFor(socketId);
	socket.emit('nearby-users', nearby);
}

function emitNearbyForAllAffected(moverSocketId) {
	// Emit for mover
	emitNearby(moverSocketId);
	// Emit for any user whose proximity relative to mover may have changed
	for (const [sid] of users.entries()) {
		if (sid === moverSocketId) continue;
		emitNearby(sid);
	}
}

io.on('connection', (socket) => {
	// Accept optional userId from query; otherwise generate one
	const incomingUserId = socket.handshake.query?.userId;
	const userId = typeof incomingUserId === 'string' && incomingUserId.trim() !== '' ? incomingUserId : generateUserId();

	// Persist user (upsert) - do not store positions in DB
	(async () => {
		try {
			await UserModel.findOneAndUpdate(
				{ userId },
				{ $setOnInsert: { userId, createdAt: new Date() } },
				{ upsert: true, new: true, setDefaultsOnInsert: true }
			);
		} catch (err) {
			console.error('Failed to upsert user:', err?.message || err);
		}
	})();

	// Initialize position at origin; frontend clamps rendering so circles stay in view
	const user = { socketId: socket.id, userId, x: 0, y: 0 };
	users.set(socket.id, user);

	// Acknowledge connection
	socket.emit('connected', { socketId: socket.id, userId });

	// Send current users to everyone
	broadcastUsers();
	emitNearbyForAllAffected(socket.id);

	// Handle movement updates from this client
	socket.on('move', (payload) => {
		// Expect { x, y }
		if (!payload || typeof payload.x !== 'number' || typeof payload.y !== 'number') {
			return;
		}
		const existing = users.get(socket.id);
		if (!existing) return;
		existing.x = payload.x;
		existing.y = payload.y;
		users.set(socket.id, existing);
		broadcastUsers();
		emitNearbyForAllAffected(socket.id);
	});

	// Chat: only deliver to users currently nearby the sender
	socket.on('chat:send', (payload) => {
		if (!payload || typeof payload.text !== 'string') return;
		const sender = users.get(socket.id);
		if (!sender) return;
		const text = payload.text.slice(0, 500); // simple length guard
		const msg = { from: { socketId: sender.socketId, userId: sender.userId }, text, ts: Date.now() };
		// Send back to sender
		socket.emit('chat:message', msg);
		// Send to all nearby recipients
		const nearby = computeNearbyFor(socket.id);
		for (const u of nearby) {
			const s = io.sockets.sockets.get(u.socketId);
			if (s) s.emit('chat:message', msg);
		}
		emitNearbyForAllAffected(socket.id);
	});

	// Clean up on disconnect
	socket.on('disconnect', () => {
		users.delete(socket.id);
		broadcastUsers();
		// Nearby lists may change for others after removal
		for (const [sid] of users.entries()) {
			emitNearby(sid);
		}
	});
});

// Connect to MongoDB then start server
const MONGODB_URI = process.env.MONGODB_URI;
if (MONGODB_URI) {
	mongoose
		.connect(MONGODB_URI, { dbName: process.env.MONGODB_DB || undefined })
		.then(() => {
			console.log('MongoDB connected');
			server.listen(PORT, () => {
				console.log(`Cosmos backend running on http://localhost:${PORT}`);
			});
		})
		.catch((err) => {
			console.error('MongoDB connection error:', err?.message || err);
			server.listen(PORT, () => {
				console.log(`Cosmos backend running (without MongoDB) on http://localhost:${PORT}`);
			});
		});
} else {
	console.warn('MONGODB_URI not set. Running without MongoDB.');
	server.listen(PORT, () => {
		console.log(`Cosmos backend running on http://localhost:${PORT}`);
	});
}

