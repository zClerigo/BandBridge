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
- **Notifications:** Receive notifications for messages, collaboration requests, band activities, and jam sessions. Mark notifications as read or unread.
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
- MongoDB Community Server running locally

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

Run the following command to populate the database with demonstration data:

```bash
npm run seed
```

The seed script creates musician accounts, teacher profiles, bands, messages, posts, collaboration requests, jam sessions, notifications, and reports.

If the database already contains data in the collections used by the seed script, the command will exit without modifying existing records.

To reset the demonstration data, run:

```bash
npm run seed -- --reset
```

**Warning:** The reset command deletes existing records in the nine seeded BandBridge collections and replaces them with demonstration data. Other collections and databases are not affected.

### Run the Application

```bash
npm start
```

Open http://localhost:3000 in your browser.

## Test Accounts

Run the seed script before using the following accounts.

| Name | Email | Password |
|---|---|---|
| Maya Torres | maya.torres@example.com | BandBridgeDemo2026! |
| Leo Mercer | leo.mercer@example.com | BandBridgeDemo2026! |

Maya is the primary demonstration account and has existing data across all major features. Leo can be used as a second account to test messaging, collaboration requests, band membership, jam session invitations, and teacher profiles.

You can also register a new account directly through the application.

## Seed Data

The seed script populates the application with the following demonstration data:

| Data | Count |
|---|---:|
| Musician accounts | 18 |
| Music teacher profiles | 6 |
| Bands | 4 |
| Conversations | 8 |
| Messages | 32 |
| Posts | 18 |
| Comments | 23 |
| Collaboration requests | 12 |
| Jam sessions and rehearsals | 11 |
| Notifications | 27 |
| Reports | 4 |

The data includes different instruments, genres, locations, skill levels, availability schedules, collaboration request statuses, band roles, and RSVP statuses.

Jam session dates are generated relative to the date the seed script is executed so that the calendar contains past and upcoming events across multiple months.

## How to Use BandBridge

1. Log in as Maya Torres using the test credentials above.
2. Open My Profile to view or edit your musician profile, availability, and matching preferences.
3. Open Discovery to find musicians using filters or the interactive map.
4. Select Recommended for You to view musicians ranked by compatibility.
5. Open Messages to view existing conversations or start a new conversation from another musician's profile.
6. Visit Posts to create, edit, or delete posts and interact with other users.
7. Open Collaboration Requests to view incoming and outgoing requests, respond to pending requests, or provide additional information.
8. Visit Bands to manage band members, open positions, gigs, and booking inquiries.
9. Open Jam Sessions to create rehearsals, invite participants, manage RSVPs, and view the calendar.
10. Check Notifications for messages, requests, invitations, and other activity.
11. Visit Teachers to search for music teachers or create a teaching profile.
12. Use the Block and Report options on musician profiles to test unwanted contact restrictions and reporting.

Log out and sign in as Leo Mercer to test interactions from another user's perspective.

## Matching System

Musician recommendations are ranked using a compatibility score based on matching preferences, location, availability, and collaboration needs.

The scoring system uses the following weights:

| Matching Factor | Points |
|---|---:|
| Each matching preferred instrument | +3 |
| Each matching preferred genre | +3 |
| Matching preferred skill level | +2 |
| Matching preferred city | +2 |
| Each shared collaboration goal | +2 |
| Each shared availability day | +1 |
| Geographic distance within 10 miles | +5 |
| Geographic distance over 10 and up to 25 miles | +3 |
| Geographic distance over 25 and up to 50 miles | +1 |
| Each day with at least 30 minutes of overlapping availability | +2 |
| Each matching required band or project instrument | +3 |
| Matching skill level for a required instrument | +2 |

Geographic distance is calculated using the Haversine formula and stored latitude and longitude coordinates. Musicians without valid coordinates receive no proximity points but can still receive points from other matching factors.

Availability scoring considers both shared days and actual overlapping time ranges. Overlapping or duplicate time slots are combined before calculating shared availability.

Band and project needs are determined using open band positions and relevant outgoing collaboration requests that are pending or need additional information. Equivalent instrument requirements are counted only once.

Higher-scoring musicians appear first in the recommendations. Matching is case-insensitive, duplicate values are not counted repeatedly, and users are excluded from their own recommendations. Discovery filters can also be applied to recommendation results.

The scoring implementation can be found in `data/users.js` and `data/matching.js`.

## Project Structure

```text
BandBridge/
├── config/       Database and session configuration
├── data/         Database operations and application logic
├── middleware/   Authentication middleware
├── public/
│   ├── css/      Stylesheets
│   ├── demo/     Demonstration images
│   └── js/       Client-side JavaScript
├── routes/       Express routes
├── seed/         Seed data and fixtures
├── test/         Automated tests
├── views/        Handlebars templates
├── app.js        Application entry point
├── helpers.js    Shared validation functions
├── seed.js       Database seed script
├── package.json
├── package-lock.json
└── README.md
```

## Testing

Make sure MongoDB is running before executing the automated tests.

To run the messaging concurrency tests:

```bash
node --test test/messagingConcurrency.test.js
```

These tests use a separate database and check messaging and blocking behavior during concurrent requests.

To run the compatibility scoring tests:

```bash
node --test test/matching.test.js
```

These tests cover the matching algorithm, including geographic proximity, overlapping availability, and band or project requirements.

To run both test files:

```bash
node --test test/messagingConcurrency.test.js test/matching.test.js
```

To check for dependency vulnerabilities:

```bash
npm audit
```

## Notes

- MongoDB must remain running while using the application.
- Internet access is required for OpenStreetMap tiles and externally hosted images.
- The bundled demonstration images use `http://localhost:3000` by default. If the application is hosted at a different origin, set the `BANDBRIDGE_SEED_ORIGIN` environment variable before running the seed script.
- BandBridge is intended to run as a single Node.js process. Messaging and other supported contact operations use a shared queue to prevent conflicts between concurrent requests and blocking actions. This synchronization does not extend across multiple application processes or direct database modifications.
- The seed reset operation is not atomic on standalone MongoDB.
- The `node_modules` directory is not included in the submission. Running `npm install` will install all required dependencies.
