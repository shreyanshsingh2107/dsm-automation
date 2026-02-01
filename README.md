# DSM Automation - Daily Status Meeting Google Sheet Automation

A production-ready web application that automates Daily Status Meeting (DSM) submissions to a Google Sheet. Users log in via Google SSO, submit their daily updates, and the system automatically fills the correct cell in the DSM Google Sheet.

## Features

- **Google OAuth SSO**: Secure authentication using Google Sign-In
- **JWT Authentication**: Token-based authentication for API access
- **Google Sheets Integration**: Automatic cell population based on user name, date, and type
- **Duplicate Prevention**: Prevents multiple submissions for the same date + type combination
- **User Validation**: Users can only submit updates for themselves
- **Admin System**: Role-based access control with admin and normal user roles
- **Error Handling**: Comprehensive error messages for all failure scenarios

## Tech Stack

### Backend
- **NestJS**: Modern Node.js framework
- **Passport**: Authentication middleware (Google OAuth + JWT)
- **Google APIs**: Google Sheets API integration via service account
- **TypeScript**: Type-safe development

### Frontend
- **React**: UI library
- **Vite**: Fast build tool and dev server
- **Axios**: HTTP client for API calls
- **CSS**: Minimal styling with modern UI

## Project Structure

```
dsm-automation/
├── backend/                 # NestJS backend
│   ├── src/
│   │   ├── auth/           # Authentication module (Google OAuth + JWT)
│   │   ├── dsm/            # DSM submission module
│   │   ├── google-sheets/  # Google Sheets service
│   │   ├── app.module.ts
│   │   └── main.ts
│   ├── package.json
│   └── tsconfig.json
├── frontend/               # React frontend
│   ├── src/
│   │   ├── pages/         # Login and DSM form pages
│   │   ├── utils/         # API and auth utilities
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
└── README.md
```

## Prerequisites

1. **Node.js** (v18 or higher)
2. **Google Cloud Project** with:
   - OAuth 2.0 credentials (for user authentication)
   - Service account with Google Sheets API enabled
   - Access to the DSM Google Sheet
3. **DSM Google Sheet** with the following structure:
   - Column A: Date
   - Column B: Type
   - Row 1 (Column C onward): User names

## Setup Instructions

### 1. Clone and Install Dependencies

```bash
cd dsm-automation

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### 2. Google Cloud Setup

#### A. Create OAuth 2.0 Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable **Google+ API** (if not already enabled)
4. Go to **APIs & Services** > **Credentials**
5. Click **Create Credentials** > **OAuth client ID**
6. Choose **Web application**
7. Add authorized redirect URI: `http://localhost:3001/auth/google/callback`
8. Copy the **Client ID** and **Client Secret**

#### B. Create Service Account

1. Go to **APIs & Services** > **Credentials**
2. Click **Create Credentials** > **Service account**
3. Create a service account and download the JSON key file
4. Enable **Google Sheets API** for your project
5. Share your DSM Google Sheet with the service account email (found in the JSON file)

### 3. Backend Configuration

1. Copy `env.example` to `.env` in the `backend` directory:

```bash
cd backend
cp env.example .env
```

2. Update `.env` with your credentials:

```env
PORT=3001
FRONTEND_URL=http://localhost:3000

JWT_SECRET=your-super-secret-jwt-key-change-this-in-production

GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
GOOGLE_CALLBACK_URL=http://localhost:3001/auth/google/callback

GOOGLE_SHEET_ID=your-google-sheet-id
GOOGLE_SERVICE_ACCOUNT_JSON=path/to/service-account-credentials.json

ADMIN_EMAILS=admin1@example.com,admin2@example.com
ADMIN_NAMES=Admin User,Manager Name
```

**Note for `GOOGLE_SERVICE_ACCOUNT_JSON`**:
- You can provide a path to the JSON file: `./credentials/service-account.json`
- Or provide the JSON content as a string (useful for deployment)

**Admin Configuration**:
- `ADMIN_EMAILS`: Comma-separated list of admin email addresses
- `ADMIN_NAMES`: Comma-separated list of admin names (alternative to emails)
- Users matching either list will have admin privileges
- Admin status is included in JWT token and visible in the UI

### 4. Frontend Configuration

1. Copy `env.example` to `.env` in the `frontend` directory:

```bash
cd frontend
cp env.example .env
```

2. Update `.env`:

```env
VITE_API_URL=http://localhost:3001
```

### 5. Google Sheet Setup

Ensure your DSM Google Sheet has the correct structure:

| A (Date) | B (Type) | C (User1) | D (User2) | E (User3) | ... |
|----------|----------|-----------|-----------|-----------|-----|
| 2024-01-15 | Focus Today | | | | |
| 2024-01-15 | Completed (Since Last Update) | | | | |
| 2024-01-16 | Focus Today | | | | |

- **Column A**: Date (YYYY-MM-DD format)
- **Column B**: Type (either "Focus Today" or "Completed (Since Last Update)")
- **Row 1, Column C onward**: User names (must match exactly with Google profile names)

## Running the Application

### Development Mode

**Terminal 1 - Backend:**
```bash
cd backend
npm run start:dev
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:3001

### Production Build

**Backend:**
```bash
cd backend
npm run build
npm run start:prod
```

**Frontend:**
```bash
cd frontend
npm run build
# Serve the dist/ folder with a web server (e.g., nginx, serve)
```

## Usage

1. **Login**: Click "Sign in with Google" and authenticate with your Google account
2. **Submit Update**: 
   - Select date (defaults to today)
   - Choose type: "Focus Today" or "Completed (Since Last Update)"
   - Enter your update text
   - Click "Submit Update"
3. **View Results**: The update is automatically written to the correct cell in your Google Sheet

## API Endpoints

### Authentication
- `GET /auth/google` - Initiate Google OAuth login
- `GET /auth/google/callback` - Google OAuth callback (handles redirect)
- `GET /auth/me` - Get current user (requires JWT)
  - Returns user info including `isAdmin` boolean field

### DSM Submission
- `POST /dsm/submit` - Submit DSM update (requires JWT)
  - Body: `{ date: string, type: string, text: string }`

## Security Features

- JWT tokens for API authentication
- User can only submit for themselves (name extracted from JWT)
- Role-based access control (Admin and Normal users)
- Admin-only routes protected with `AdminGuard`
- Prevents overwriting existing data in Google Sheet
- Environment variables for all secrets
- CORS protection

## Admin System

The application supports role-based access control with admin and normal user roles:

### Configuration
- Set `ADMIN_EMAILS` environment variable with comma-separated admin emails
- Or set `ADMIN_NAMES` environment variable with comma-separated admin names
- Users matching either list will be granted admin privileges

### Features
- Admin status is included in JWT token
- Admin badge displayed in UI for admin users
- Use `@UseGuards(AdminGuard)` decorator to protect admin-only routes
- Example: `@Get('admin/users') @UseGuards(AdminGuard) async getUsers() { ... }`

## Error Handling

The application handles various error scenarios:

- **User not found in sheet**: Error message if user name doesn't match sheet header
- **Date/Type not found**: Error if the date and type combination doesn't exist in the sheet
- **Cell already has data**: Prevents overwriting existing submissions
- **Duplicate submission**: Frontend and backend validation
- **Google API failures**: Graceful error messages

## Troubleshooting

### "User not found in sheet header"
- Ensure your Google profile name matches exactly with the name in Row 1 of the sheet
- Check for extra spaces or case sensitivity

### "No row found for date and type"
- Ensure the date exists in Column A
- Ensure the type exists in Column B for that date
- Date format must be YYYY-MM-DD

### "Failed to update Google Sheet"
- Verify service account has access to the sheet
- Check that Google Sheets API is enabled
- Verify `GOOGLE_SHEET_ID` is correct (found in the sheet URL)

### OAuth redirect issues
- Ensure `GOOGLE_CALLBACK_URL` matches the authorized redirect URI in Google Cloud Console
- Check that `FRONTEND_URL` is correct

## License

ISC

## Support

For issues or questions, please check:
1. Google Sheets API documentation
2. Google OAuth 2.0 documentation
3. NestJS documentation

