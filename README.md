# BandBridge

BandBridge is a web application that helps musicians find people to collaborate with, form bands, schedule rehearsals, and connect with music teachers. Users can discover musicians based on their interests, instruments, skill levels, location, and availability.

This project was developed for CS 546: Web Programming I at Stevens Institute of Technology.

## Team Members

- Aryan Rawat
- Zidanni Clerigo
- Pratiksha Dadhania

## Features

- **Musician Profiles:** Customize your profile with your instruments, genres, skill level, equipment, interests, and availability.
- **Discovery and Matching:** Search for musicians using filters, explore nearby musicians on an interactive map, and receive personalized recommendations.
- **Messaging:** Start private conversations with other musicians.
- **Posts:** Share updates, create posts with images, and interact through likes and comments.
- **Collaboration Requests:** Send requests to other musicians, accept or decline invitations, and request additional information.
- **Bands:** Create bands, manage members and roles, advertise open positions, share updates and gigs, and receive booking inquiries.
- **Jam Sessions:** Schedule jam sessions and rehearsals, invite participants, manage RSVPs, track attendance, and view upcoming sessions on a calendar.
- **Music Teachers:** Create teaching profiles and search for teachers by instrument, skill level, lesson format, and location.
- **Notifications:** Receive notifications for messages, collaboration requests, band activities, and jam sessions.
- **Blocking and Reporting:** Block unwanted contact and report users or inappropriate content.

## Technologies Used

- Node.js
- Express
- MongoDB
- Handlebars
- HTML, CSS, and JavaScript
- Leaflet and OpenStreetMap
- bcrypt
- express-session

## Getting Started

### Requirements

- Node.js 22.23.5 or higher
- npm
- MongoDB running locally

### Installation

Clone the repository or extract the submitted ZIP file.

```bash
git clone https://github.com/zClerigo/BandBridge.git
cd BandBridge
```

Install the dependencies:

```bash
npm install
```

Make sure MongoDB is running before continuing.

The default database configuration is located in `config/settings.js`:

```javascript
export const mongoConfig = {
  serverUrl: 'mongodb://localhost:27017/',
  database: 'BandBridge'
};
```

### Seed the Database

```bash
npm run seed
```

### Run the Application

```bash
npm start
```

Open http://localhost:3000 in your browser.

## Test Accounts

Run the seed script before using the test accounts below.

| Email | Password |
|---|---|
| TBD | TBD |
| TBD | TBD |
| TBD | TBD |

You can also register a new account directly through the application.

## How to Use BandBridge

1. Register an account or log in using a test account.
2. Edit your musician profile and set your matching preferences.
3. Use Discovery to find musicians through filters, recommendations, or the map.
4. Message another musician or send a collaboration request.
5. Create a band, invite members, and add open positions.
6. Schedule a jam session or rehearsal and invite participants.
7. Check your notifications for new messages, requests, and invitations.

The Posts page can be used to share updates with the community. The Teachers page allows users to create teaching profiles or find music lessons.

## Matching System

Musician recommendations are ranked using a compatibility score based on matching preferences and profile information.

The scoring system considers instruments, genres, skill levels, preferred cities, collaboration goals, and shared availability days.

Higher-scoring musicians appear first in the recommendations. Matching is case-insensitive, and users are excluded from their own recommendations.

The scoring implementation can be found in `data/users.js`.

## Project Structure

```text
BandBridge/
├── config/       Database and session configuration
├── data/         Database operations and application logic
├── middleware/   Authentication middleware
├── public/
│   ├── css/      Stylesheets
│   └── js/       Client-side JavaScript
├── routes/       Express routes
├── test/         Automated tests
├── views/        Handlebars templates
├── app.js        Application entry point
├── helpers.js    Shared validation functions
├── seed.js       Database seed script
├── package.json
└── README.md
```

## Testing

With MongoDB running, the messaging concurrency tests can be executed using:

```bash
node --test test/messagingConcurrency.test.js
```

These tests use a separate database and check messaging and blocking behavior during concurrent requests.

To check for dependency vulnerabilities:

```bash
npm audit
```

## Notes

- MongoDB must remain running while using the application.
- Internet access is required for OpenStreetMap tiles and externally hosted images.
- BandBridge is intended to run as a single Node.js process. Messaging and other supported contact operations use a shared queue to prevent conflicts between concurrent requests and blocking actions.
- The `node_modules` directory is not included in the submission. Running `npm install` will install all required dependencies.
