const fs = require('fs').promises;
const path = require('path');

// Use /tmp directory for Netlify serverless functions
const DATA_DIR = '/tmp/beer-counter-data';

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
    await ensureDataDir();
    await initSessionsFile();
    const sessionsPath = path.join(DATA_DIR, 'sessions.json');
    const data = await fs.readFile(sessionsPath, 'utf8');
    return JSON.parse(data);
}

// Write sessions.json
async function writeSessions(sessions) {
    await ensureDataDir();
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
    await ensureDataDir();
    const sessionPath = path.join(DATA_DIR, `session_${sessionId}.json`);
    await fs.writeFile(sessionPath, JSON.stringify(sessionData, null, 2));
}

exports.handler = async (event, context) => {
    const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Content-Type': 'application/json'
    };

    // Handle preflight requests
    if (event.httpMethod === 'OPTIONS') {
        return {
            statusCode: 200,
            headers,
            body: ''
        };
    }

    try {
        // Parse the path - handle both direct function calls and API proxy
        let path = event.path
            .replace('/.netlify/functions/sessions', '')
            .replace('/api/sessions', '');
        
        // Remove leading slash if present
        if (path.startsWith('/')) {
            path = path.substring(1);
        }
        
        const pathParts = path ? path.split('/').filter(p => p) : [];

        console.log('==== REQUEST DEBUG ====');
        console.log('Original path:', event.path);
        console.log('Parsed path:', path);
        console.log('Path parts:', pathParts);
        console.log('HTTP Method:', event.httpMethod);
        console.log('Body:', event.body);
        console.log('=====================');

        // GET /api/sessions - Get all active sessions
        if (event.httpMethod === 'GET' && pathParts.length === 0) {
            const { sessions } = await readSessions();
            const activeSessions = [];

            for (const sessionId of sessions) {
                try {
                    const session = await readSessionFile(sessionId);
                    if (!session.ended) {
                        activeSessions.push(session);
                    }
                } catch (error) {
                    console.error(`Error reading session ${sessionId}:`, error);
                }
            }

            return {
                statusCode: 200,
                headers,
                body: JSON.stringify(activeSessions)
            };
        }

        // GET /api/sessions/:id - Get specific session
        if (event.httpMethod === 'GET' && pathParts.length === 1) {
            const sessionId = pathParts[0];
            try {
                const session = await readSessionFile(sessionId);
                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify(session)
                };
            } catch (error) {
                return {
                    statusCode: 404,
                    headers,
                    body: JSON.stringify({ error: 'Session not found' })
                };
            }
        }

        // POST /api/sessions - Create new session
        if (event.httpMethod === 'POST' && pathParts.length === 0) {
            console.log('Creating session, body:', event.body);
            
            const body = event.body ? JSON.parse(event.body) : {};
            const { place } = body;
            
            if (!place) {
                return {
                    statusCode: 400,
                    headers,
                    body: JSON.stringify({ error: 'Place is required' })
                };
            }

            const sessionId = Date.now().toString();

            const newSession = {
                id: sessionId,
                place: place,
                start_time: new Date().toISOString(),
                ended: false,
                participants: []
            };

            const { sessions } = await readSessions();
            sessions.push(sessionId);
            await writeSessions(sessions);
            await writeSessionFile(sessionId, newSession);

            console.log('Session created:', newSession);

            return {
                statusCode: 200,
                headers,
                body: JSON.stringify(newSession)
            };
        }

        // POST /api/sessions/:id/join - Join session
        if (event.httpMethod === 'POST' && pathParts.length === 2 && pathParts[1] === 'join') {
            console.log('Joining session:', pathParts[0]);
            const sessionId = pathParts[0];
            
            try {
                const body = event.body ? JSON.parse(event.body) : {};
                const { name } = body;
                
                if (!name) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ error: 'Name is required' })
                    };
                }

                const session = await readSessionFile(sessionId);

                if (session.participants.some(p => p.person_name === name)) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ error: 'Name already exists in this session' })
                    };
                }

                const personId = Date.now().toString();
                const newParticipant = {
                    id: personId,
                    person_name: name,
                    counter: 0,
                    pendingConfirmation: false
                };

                session.participants.push(newParticipant);
                await writeSessionFile(sessionId, session);

                console.log('Participant joined:', newParticipant);

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify(session)
                };
            } catch (error) {
                console.error('Error joining session:', error);
                return {
                    statusCode: 500,
                    headers,
                    body: JSON.stringify({ error: 'Failed to join session', details: error.message })
                };
            }
        }

        // POST /api/sessions/:id/increment - Request increment
        if (event.httpMethod === 'POST' && pathParts.length === 2 && pathParts[1] === 'increment') {
            console.log('Requesting increment for session:', pathParts[0]);
            const sessionId = pathParts[0];
            
            try {
                const body = event.body ? JSON.parse(event.body) : {};
                const { participantId } = body;
                
                if (!participantId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ error: 'participantId is required' })
                    };
                }

                const session = await readSessionFile(sessionId);
                const participant = session.participants.find(p => p.id === participantId);

                if (!participant) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ error: 'Participant not found' })
                    };
                }

                if (participant.pendingConfirmation) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ error: 'Already has pending confirmation' })
                    };
                }

                participant.pendingConfirmation = true;
                await writeSessionFile(sessionId, session);

                console.log('Increment requested for:', participantId);

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify(session)
                };
            } catch (error) {
                console.error('Error requesting increment:', error);
                return {
                    statusCode: 500,
                    headers,
                    body: JSON.stringify({ error: 'Failed to request increment', details: error.message })
                };
            }
        }

        // POST /api/sessions/:id/confirm - Confirm increment
        if (event.httpMethod === 'POST' && pathParts.length === 2 && pathParts[1] === 'confirm') {
            console.log('Confirming increment for session:', pathParts[0]);
            const sessionId = pathParts[0];
            
            try {
                const body = event.body ? JSON.parse(event.body) : {};
                const { participantId } = body;
                
                if (!participantId) {
                    return {
                        statusCode: 400,
                        headers,
                        body: JSON.stringify({ error: 'participantId is required' })
                    };
                }

                const session = await readSessionFile(sessionId);
                const participant = session.participants.find(p => p.id === participantId);

                if (!participant) {
                    return {
                        statusCode: 404,
                        headers,
                        body: JSON.stringify({ error: 'Participant not found' })
                    };
                }

                participant.counter++;
                participant.pendingConfirmation = false;
                await writeSessionFile(sessionId, session);

                console.log('Increment confirmed for:', participantId, 'New count:', participant.counter);

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify(session)
                };
            } catch (error) {
                console.error('Error confirming increment:', error);
                return {
                    statusCode: 500,
                    headers,
                    body: JSON.stringify({ error: 'Failed to confirm increment', details: error.message })
                };
            }
        }

        // POST /api/sessions/:id/end - End session
        if (event.httpMethod === 'POST' && pathParts.length === 2 && pathParts[1] === 'end') {
            console.log('🔴 END SESSION ROUTE MATCHED');
            console.log('Session ID:', pathParts[0]);
            const sessionId = pathParts[0];
            
            try {
                console.log('Attempting to read session file...');
                const session = await readSessionFile(sessionId);
                console.log('Session loaded:', session);
                
                session.ended = true;
                session.end_time = new Date().toISOString();
                
                console.log('Writing updated session...');
                await writeSessionFile(sessionId, session);

                console.log('✅ Session ended successfully');

                return {
                    statusCode: 200,
                    headers,
                    body: JSON.stringify(session)
                };
            } catch (error) {
                console.error('❌ Error ending session:', error);
                console.error('Error details:', {
                    message: error.message,
                    stack: error.stack,
                    sessionId: sessionId
                });
                return {
                    statusCode: 500,
                    headers,
                    body: JSON.stringify({ 
                        error: 'Failed to end session', 
                        details: error.message,
                        sessionId: sessionId
                    })
                };
            }
        }

        console.log('❌ NO ROUTE MATCHED');
        console.log('Method:', event.httpMethod);
        console.log('Path parts:', pathParts);
        console.log('Path parts length:', pathParts.length);
        if (pathParts.length === 2) {
            console.log('Second part:', pathParts[1]);
            console.log('Is "end"?', pathParts[1] === 'end');
        }
        
        return {
            statusCode: 404,
            headers,
            body: JSON.stringify({ 
                error: 'Route not found', 
                method: event.httpMethod, 
                path: event.path,
                pathParts: pathParts,
                pathPartsLength: pathParts.length
            })
        };

    } catch (error) {
        console.error('Function error:', error);
        console.error('Error stack:', error.stack);
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ 
                error: 'Internal server error', 
                message: error.message,
                stack: error.stack
            })
        };
    }
};
