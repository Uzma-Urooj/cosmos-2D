import React, { useEffect, useRef } from 'react';
import { Application, Graphics } from 'pixi.js';
import { io } from 'socket.io-client';

export default function PixiStage({ width = 800, height = 600 }) {
	const containerRef = useRef(null);
	const appRef = useRef(null);
	const keysRef = useRef(new Set());
	const posRef = useRef({ x: width / 2, y: height / 2 });
	const speedRef = useRef(200); // pixels per second
	const socketRef = useRef(null);
	const selfRef = useRef({ socketId: null, userId: null });
	const othersRef = useRef(new Map()); // socketId -> Graphics
	const nearbyRef = useRef(new Set()); // socketIds that are nearby
	const chatEnabledRef = useRef(false);
	const [chatEnabled, setChatEnabled] = React.useState(false);
	const [messages, setMessages] = React.useState([]);
	const [input, setInput] = React.useState('');

	useEffect(() => {
		let loopId;
		let isMounted = true;
		let cleanup = () => {};

		const init = async () => {
			if (!containerRef.current) return;

			// Pixi v8: create then async init
			const app = new Application();
			await app.init({
				background: '#0b1020',
				resizeTo: containerRef.current
			});
			if (!isMounted) {
				app.destroy(true);
				return;
			}

			appRef.current = app;

			// Safely append canvas/view
			const canvasEl = app.canvas || app.view;
			if (canvasEl && containerRef.current) {
				try {
					containerRef.current.appendChild(canvasEl);
				} catch {}
			}

			// Player circle
			const circle = new Graphics();
			const radius = 12;
			circle.circle(posRef.current.x, posRef.current.y, radius);
			circle.fill('#60a5fa');
			app.stage.addChild(circle);

			// Initial size
			app.renderer.resize(width, height);

			// Sockets
			const socket = io('http://localhost:4000', { transports: ['websocket'] });
			socketRef.current = socket;

			socket.on('connected', (data) => {
				selfRef.current.socketId = data.socketId;
				selfRef.current.userId = data.userId;
			});

			// Nearby
			socket.on('nearby-users', (list) => {
				const set = nearbyRef.current;
				set.clear();
				if (Array.isArray(list)) {
					for (const u of list) {
						if (u && u.socketId) set.add(u.socketId);
					}
				}
				const enabled = set.size > 0;
				chatEnabledRef.current = enabled;
				setChatEnabled(enabled);
			});

			// Users render
			socket.on('users', (list) => {
				const selfId = selfRef.current.socketId;
				const seen = new Set();
				for (const u of list) {
					if (!u || u.socketId === selfId) continue;
					seen.add(u.socketId);
					let g = othersRef.current.get(u.socketId);
					if (!g) {
						g = new Graphics();
						app.stage.addChild(g);
						othersRef.current.set(u.socketId, g);
					}
					g.clear();
					// Clamp other users so their circles stay fully visible
					const ox = Math.max(radius, Math.min(width - radius, u.x));
					const oy = Math.max(radius, Math.min(height - radius, u.y));
					g.circle(ox, oy, radius);
					const isNearby = nearbyRef.current.has(u.socketId);
					g.fill(isNearby ? '#22c55e' : '#fbbf24');
				}
				for (const [sid, g] of othersRef.current.entries()) {
					if (!seen.has(sid)) {
						g.destroy();
						othersRef.current.delete(sid);
					}
				}
			});

			socket.on('chat:message', (msg) => {
				if (!msg || typeof msg.text !== 'string' || !msg.from) return;
				setMessages((prev) => [...prev.slice(-49), msg]);
			});

			// Emit movement throttle
			let lastSent = 0;
			function emitPosition(nowMs) {
				if (!socketRef.current) return;
				if (nowMs - lastSent < 50) return;
				lastSent = nowMs;
				socketRef.current.emit('move', { x: posRef.current.x, y: posRef.current.y });
			}

			// Input
			function onKeyDown(e) {
				keysRef.current.add(e.key.toLowerCase());
			}
			function onKeyUp(e) {
				keysRef.current.delete(e.key.toLowerCase());
			}
			window.addEventListener('keydown', onKeyDown);
			window.addEventListener('keyup', onKeyUp);

			// Loop
			let last = performance.now();
			const tick = () => {
				const now = performance.now();
				const dt = (now - last) / 1000;
				last = now;

				let dx = 0;
				let dy = 0;
				const keys = keysRef.current;
				if (keys.has('w') || keys.has('arrowup')) dy -= 1;
				if (keys.has('s') || keys.has('arrowdown')) dy += 1;
				if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
				if (keys.has('d') || keys.has('arrowright')) dx += 1;

				if (dx !== 0 && dy !== 0) {
					const inv = 1 / Math.sqrt(2);
					dx *= inv;
					dy *= inv;
				}

				if (dx !== 0 || dy !== 0) {
					const s = speedRef.current;
					posRef.current.x += dx * s * dt;
					posRef.current.y += dy * s * dt;

					const minX = radius;
					const maxX = width - radius;
					const minY = radius;
					const maxY = height - radius;
					posRef.current.x = Math.max(minX, Math.min(maxX, posRef.current.x));
					posRef.current.y = Math.max(minY, Math.min(maxY, posRef.current.y));

					circle.clear();
					circle.circle(posRef.current.x, posRef.current.y, radius);
					circle.fill('#60a5fa');
					emitPosition(now);
				}
			};
			const rafLoop = () => {
				tick();
				loopId = requestAnimationFrame(rafLoop);
			};
			loopId = requestAnimationFrame(rafLoop);

			// Define cleanup now that everything is set
			cleanup = () => {
				window.removeEventListener('keydown', onKeyDown);
				window.removeEventListener('keyup', onKeyUp);
				cancelAnimationFrame(loopId);
				if (socketRef.current) {
					socketRef.current.disconnect();
					socketRef.current = null;
				}
				setMessages([]);
				setInput('');
				for (const [, g] of othersRef.current.entries()) {
					g.destroy();
				}
				othersRef.current.clear();
				app.destroy(true);
				appRef.current = null;
			};
		};

		init();

		return () => {
			isMounted = false;
			cleanup();
		};
	}, [width, height]);

	return (
		<div className="pixi-stage" ref={containerRef} style={{ width: `${width}px`, height: `${height}px`, position: 'relative' }}>
			{/* Chat Panel (only show when enabled or when history exists) */}
			{(chatEnabled || messages.length > 0) && (
			<div className="chat-panel">
				<div className="chat-list">
					{messages.map((m, idx) => (
						<div key={idx} className="chat-item">
							<span className="chat-user">{m.from.userId || m.from.socketId}</span>
							<span>: </span>
							<span>{m.text}</span>
						</div>
					))}
				</div>
				<form className="chat-form" onSubmit={(e) => {
					e.preventDefault();
					if (!chatEnabledRef.current) return;
					const text = input.trim();
					if (!text) return;
					if (socketRef.current) {
						socketRef.current.emit('chat:send', { text });
					}
					setInput('');
				}}>
					<input
						className="chat-input"
						type="text"
						value={input}
						onChange={(e) => setInput(e.target.value)}
						placeholder={chatEnabled ? 'Type a message…' : 'Move near someone to chat'}
						disabled={!chatEnabled}
					/>
					<button className="chat-send" type="submit" disabled={!chatEnabled}>
						Send
					</button>
				</form>
			</div>
			)}
		</div>
	);
}

