# College Management and Student Services Portal

A full-stack college portal for student admissions, fee management, leave applications, and administration.

## Features

- Student registration and login
- Admin login and dashboard
- Admission application and status tracking
- Fee account and payment records
- Leave application submission and approval
- SQLite database with automatic schema setup

## Requirements

- Node.js 22 or newer
- npm

The project uses Node.js's built-in `node:sqlite` module, so no external database server or SQLite package is required.

## Installation

Open PowerShell in the project directory and install dependencies:

```powershell
npm install
```

## Configuration

Copy or edit `.env` in the project root:

```env
PORT=3000
JWT_SECRET=change-this-secret
SQLITE_DB_PATH=./data/college.db
```

- `PORT`: HTTP port for the application
- `JWT_SECRET`: Secret used to sign login tokens
- `SQLITE_DB_PATH`: SQLite database location

## Running the Project

Start the server:

```powershell
npm start
```

Open the application:

- Main portal: http://localhost:3000
- Student login: http://localhost:3000/student-login.html
- Admin login: http://localhost:3000/admin-login.html

The database schema is created automatically at startup. Demo accounts are also seeded when they do not already exist.

## Demo Accounts

### Student

- Email: `student@college.edu`
- Password: `Student@123`

### Admin

- Email: `admin@college.edu`
- Password: `Admin@123`

## Testing

Run the API test suite:

```powershell
npm test
```

The health endpoint can be checked directly:

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

## Project Structure

```text
api/                 Vercel serverless entry point
data/                SQLite database and legacy JSON data
public/              Frontend HTML, CSS, and JavaScript
src/
  config/            Course and application configuration
  db/                SQLite database operations
  middleware/        Authentication middleware
  routes/            Auth, student, and admin API routes
  utils/             Shared utility functions
tests/               API integration tests
server.js            Express application entry point
sqlite_schema.sql    SQLite database schema
```
