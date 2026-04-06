# Cosmos 2D – Virtual Proximity Chat

A real-time 2D virtual environment where users can move around and interact with each other based on proximity.

---

## Overview

Cosmos 2D simulates a virtual space where:

* Users move in a 2D world
* Other users are visible in real-time
* Chat is enabled only when users are nearby
* Moving away disconnects the chat

This mimics real-world proximity-based communication.

---

## Tech Stack

### Frontend

* React (Vite)
* PixiJS (Canvas rendering)
* Tailwind CSS

### Backend

* Node.js (Express)
* Socket.IO (real-time communication)
* MongoDB (user storage)

---

## Features

* 🎮 Smooth user movement (WASD / Arrow keys)
* 👥 Real-time multiplayer environment
* 📍 Proximity detection using distance logic
* 💬 Chat system (enabled only when users are nearby)
* 🎨 Clean and minimal UI

---

## How It Works

1. User joins the app and gets a unique ID
2. Movement is sent to the server via Socket.IO
3. Server tracks positions of all users
4. Distance between users is calculated
5. If users are within a defined radius:

   * Chat is enabled
   * Messages are shared
6. If users move apart:

   * Chat is disabled

---

## Demo Explanation

This project demonstrates:

1. Users moving using keyboard controls (WASD / Arrow keys)
2. Multiple users visible in real-time across different tabs
3. Color change based on proximity (green when near, yellow when far)
4. Chat input gets enabled when users are close
5. Messages can only be sent when users are nearby
6. Chat input gets disabled again when users move away

```

## Project Structure

```
COSMOS-APP/
├── backend/
│   ├── server.js
│   └── package.json
│
├── frontend/
│   ├── src/
│   ├── public/
│   └── package.json
│
└── .gitignore
```

---

## ⚙️ Setup Instructions

### 1. Clone the repository

```
git clone https://github.com/your-username/cosmos-2d.git
cd cosmos-2d
```

---

### 2. Install dependencies

#### Backend

```
cd backend
npm install
```

#### Frontend

```
cd frontend
npm install
```

---

### 3. Run the project

#### Start backend

```
cd backend
npm run dev
```

#### Start frontend

```
cd frontend
npm run dev
```

---

## Usage

* Open the app in multiple browser windows
* Move using keyboard
* Approach another user to enable chat
* Move away to disable chat

---

## Testing

* Open multiple tabs/devices
* Verify real-time movement
* Check proximity-based color change
* Test chat enable/disable behavior

---

## Future Improvements

* Avatar customization
* Private chat rooms
* Voice chat
* Persistent chat history

---

## Author

* Uzma Urooj
