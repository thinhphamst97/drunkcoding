# Beer Counter - Party Tracker

A web application to track beer consumption at parties with session management and peer confirmation.

## Features

- Create multiple party sessions
- Join sessions with your name
- Track beer count with peer confirmation
- Real-time session duration display
- End session with results and winner display
- Server-side data storage

## Data Storage Structure

### sessions.json
Stores list of all session IDs:
```json
{
  "sessions": ["1234567890", "1234567891"]
}
```

### session_<id>.json
Individual session files with structure:
```json
{
  "id": "1234567890",
  "place": "John's House",
  "start_time": "2025-12-16T10:00:00.000Z",
  "ended": false,
  "end_time": null,
  "participants": [
    {
      "id": "1234567900",
      "person_name": "John",
      "counter": 3,
      "pendingConfirmation": false
    }
  ]
}
```

## Installation

1. Install dependencies:
```bash
npm install
```

2. Start the server:
```bash
npm start
```

For development with auto-restart:
```bash
npm run dev
```

3. Open your browser and navigate to:
```
http://localhost:3000
```

## API Endpoints

- `GET /api/sessions` - Get all active sessions
- `GET /api/sessions/:id` - Get specific session
- `POST /api/sessions` - Create new session
- `POST /api/sessions/:id/join` - Join session
- `POST /api/sessions/:id/increment` - Request beer increment
- `POST /api/sessions/:id/confirm` - Confirm beer increment
- `POST /api/sessions/:id/end` - End session

## Data Directory

All session data is stored in the `data/` directory:
- `data/sessions.json` - Master list of sessions
- `data/session_<id>.json` - Individual session files

## Technologies Used

- **Backend**: Node.js, Express (local) / Netlify Functions (serverless)
- **Frontend**: Vanilla JavaScript, HTML5, CSS3
- **Storage**: File-based JSON storage

## Deployment to Netlify

### Method 1: Deploy via Netlify CLI

1. Install Netlify CLI:
```bash
npm install -g netlify-cli
```

2. Login to Netlify:
```bash
netlify login
```

3. Deploy:
```bash
netlify deploy --prod
```

### Method 2: Deploy via Git

1. Push your code to GitHub:
```bash
git add .
git commit -m "Add Netlify support"
git push origin main
```

2. Go to [Netlify](https://app.netlify.com/)
3. Click "Add new site" → "Import an existing project"
4. Select your GitHub repository
5. Netlify will auto-detect the `netlify.toml` configuration
6. Click "Deploy site"

### Method 3: Deploy via Netlify Drop

1. Build your site locally (not required for this project)
2. Drag and drop the `public` folder to [Netlify Drop](https://app.netlify.com/drop)

**Note**: Netlify serverless functions use `/tmp` storage, which means data is temporary and will be lost between deployments. For production use, consider using a database service like:
- Netlify Blobs
- Firebase Realtime Database
- MongoDB Atlas
- Supabase

### Environment Configuration

The app automatically detects if it's running locally or on Netlify:
- **Local**: Uses `http://localhost:3000/api`
- **Netlify**: Uses `/api` (proxied to `/.netlify/functions`)

## Local Development

For local development with the original Express server:

```bash
npm start
```

Or with auto-reload:
```bash
npm run dev
```

## Usage

1. **Create Session**: Click "Create New Session" and enter the party location
2. **Join Session**: Click "Join Session" on any active session and enter your name
3. **Add Beer**: Click "+1" when you open a beer
4. **Confirm**: Another participant must confirm your beer count
5. **End Session**: Click "End Session" to see final results and winner
