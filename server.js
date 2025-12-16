const express = require('express');
const cors = require('cors');
const fs = require('fs').promises;
const path = require('path');

const app = express();
const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Ensure data directory exists
async function ensureDataDir() {
    try {
        await fs.access(DATA_DIR);
    } catch {
        await fs.mkdir(DATA_DIR, { recursive: true });
    }
}

// Initialize sessions.json if it doesn't exist
async function initSessionsFile() {
    const sessionsPath = path.join(DATA_DIR, 'sessions.json');
    try {
        await fs.access(sessionsPath);
    } catch {
        await fs.writeFile(sessionsPath, JSON.stringify({ sessions: [] }, null, 2));
    }
}

// Read sessions.json
async function readSessions() {
    const sessionsPath = path.join(DATA_DIR, 'sessions.json');
    const data = await fs.readFile(sessionsPath, 'utf8');
    return JSON.parse(data);
}

// Write sessions.json
async function writeSessions(sessions) {
    const sessionsPath = path.join(DATA_DIR, 'sessions.json');
    await fs.writeFile(sessionsPath, JSON.stringify({ sessions }, null, 2));
}

// Read individual session file
async function readSessionFile(sessionId) {
    const sessionPath = path.join(DATA_DIR, `session_${sessionId}.json`);
    const data = await fs.readFile(sessionPath, 'utf8');
    return JSON.parse(data);
}

// Write individual session file
async function writeSessionFile(sessionId, sessionData) {
    const sessionPath = path.join(DATA_DIR, `session_${sessionId}.json`);
    await fs.writeFile(sessionPath, JSON.stringify(sessionData, null, 2));
}

// API Routes

// Get all active sessions
app.get('/api/sessions', async (req, res) => {
    try {
        const { sessions } = await readSessions();
        const activeSessions = [];

        for (const sessionId of sessions) {
            const session = await readSessionFile(sessionId);
            if (!session.ended) {
                activeSessions.push(session);
            }
        }

        res.json(activeSessions);
    } catch (error) {
        console.error('Error getting sessions:', error);
        res.status(500).json({ error: 'Failed to get sessions' });
    }
});

// Get specific session
app.get('/api/sessions/:id', async (req, res) => {
    try {
        const session = await readSessionFile(req.params.id);
        res.json(session);
    } catch (error) {
        console.error('Error getting session:', error);
        res.status(404).json({ error: 'Session not found' });
    }
});

// Create new session
app.post('/api/sessions', async (req, res) => {
    try {
        const { place } = req.body;
        const sessionId = Date.now().toString();

        const newSession = {
            id: sessionId,
            place: place,
            start_time: new Date().toISOString(),
            ended: false,
            participants: []
        };

        // Add to sessions list
        const { sessions } = await readSessions();
        sessions.push(sessionId);
        await writeSessions(sessions);

        // Create individual session file
        await writeSessionFile(sessionId, newSession);

        res.json(newSession);
    } catch (error) {
        console.error('Error creating session:', error);
        res.status(500).json({ error: 'Failed to create session' });
    }
});

// Join session (add participant)
app.post('/api/sessions/:id/join', async (req, res) => {
    try {
        const { name } = req.body;
        const session = await readSessionFile(req.params.id);

        // Check if name already exists
        if (session.participants.some(p => p.person_name === name)) {
            return res.status(400).json({ error: 'Name already exists in this session' });
        }

        const personId = Date.now().toString();
        const newParticipant = {
            id: personId,
            person_name: name,
            counter: 0,
            pendingConfirmation: false
        };

        session.participants.push(newParticipant);
        await writeSessionFile(req.params.id, session);

        res.json(session);
    } catch (error) {
        console.error('Error joining session:', error);
        res.status(500).json({ error: 'Failed to join session' });
    }
});

// Request increment
app.post('/api/sessions/:id/increment', async (req, res) => {
    try {
        const { participantId } = req.body;
        const session = await readSessionFile(req.params.id);

        const participant = session.participants.find(p => p.id === participantId);
        if (!participant) {
            return res.status(404).json({ error: 'Participant not found' });
        }

        if (participant.pendingConfirmation) {
            return res.status(400).json({ error: 'Already has pending confirmation' });
        }

        participant.pendingConfirmation = true;
        await writeSessionFile(req.params.id, session);

        res.json(session);
    } catch (error) {
        console.error('Error requesting increment:', error);
        res.status(500).json({ error: 'Failed to request increment' });
    }
});

// Confirm increment
app.post('/api/sessions/:id/confirm', async (req, res) => {
    try {
        const { participantId } = req.body;
        const session = await readSessionFile(req.params.id);

        const participant = session.participants.find(p => p.id === participantId);
        if (!participant) {
            return res.status(404).json({ error: 'Participant not found' });
        }

        participant.counter++;
        participant.pendingConfirmation = false;
        await writeSessionFile(req.params.id, session);

        res.json(session);
    } catch (error) {
        console.error('Error confirming increment:', error);
        res.status(500).json({ error: 'Failed to confirm increment' });
    }
});

// End session
app.post('/api/sessions/:id/end', async (req, res) => {
    try {
        const session = await readSessionFile(req.params.id);
        session.ended = true;
        session.end_time = new Date().toISOString();
        await writeSessionFile(req.params.id, session);

        res.json(session);
    } catch (error) {
        console.error('Error ending session:', error);
        res.status(500).json({ error: 'Failed to end session' });
    }
});

// Initialize and start server
async function startServer() {
    await ensureDataDir();
    await initSessionsFile();

    app.listen(PORT, () => {
        console.log(`🍺 Beer Counter Server running on http://localhost:${PORT}`);
        console.log(`📁 Data stored in: ${DATA_DIR}`);
    });
}

startServer();
