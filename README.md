# BandBridge

## Project Overview

BandBridge is a full-stack web application designed to connect musicians, facilitate musical collaboration, and simplify band management. The platform allows musicians to discover compatible collaborators, communicate with other users, form bands, organize jam sessions and rehearsals, share musical updates, and find music teachers.

BandBridge combines location-based discovery, personalized compatibility recommendations, and collaboration management into a centralized platform for musicians of all experience levels.

## Team Members

**Stevens Institute of Technology — CS 546: Web Programming I**

- Aryan Rawat
- Zidanni Clerigo
- Pratiksha Dadhania

## Features

### Authentication and User Profiles

- Secure account registration and login.
- Password hashing using bcrypt.
- Session-based authentication and protected routes.
- Customizable musician profiles with biographies, instruments, genres, skill levels, equipment, interests, and profile pictures.
- Collaboration availability and personalized matching preferences.

### Musician Discovery and Matching

- Browse and search musician profiles.
- Filter musicians by instrument, genre, skill level, and location.
- Interactive map using Leaflet and OpenStreetMap.
- Personalized compatibility scores and ranked recommendations.
- Direct access to musician profiles from search results and map markers.

### Messaging

- Private messaging between registered users.
- Conversation history and conversation management.
- Blocking enforcement in both directions.

### Community Posts

- Create, view, edit, and delete posts.
- Share musical updates, opportunities, and optional images.
- Interact with posts through likes and comments.
- Author-only editing and deletion permissions.
- Report inappropriate content.

### Collaboration Requests

- Send structured collaboration requests specifying musical roles, genres, skill levels, availability, location, and additional details.
- View incoming and outgoing requests.
- Accept, decline, or request additional information.
- Submit additional information and continue collaboration discussions.
- Associate eligible requests with existing bands.

### Band Management

- Create and customize band profiles.
- Invite musicians and manage band membership.
- Assign member roles.
- Advertise open positions and musical requirements.
- Share band updates and upcoming gigs.
- Receive booking inquiries through the Book Us feature.

### Jam Sessions and Rehearsals

- Organize jam sessions and rehearsals.
- Specify dates, times, locations, and descriptions.
- Invite participants and manage attendance.
- RSVP with Going, Maybe, or Declined responses.
- Associate sessions with bands and collaboration requests.
- View upcoming sessions through an interactive monthly calendar.

### Notifications

- Receive notifications for messages, collaboration requests, band invitations, booking inquiries, and jam session activities.
- View read and unread notifications.
- Access related activities directly from the notification inbox.

### Blocking and Reporting

- Block and unblock other users.
- Manage blocked users through a dedicated page.
- Prevent prohibited contact through messaging and collaboration workflows.
- Report users and inappropriate posts with a reason and description.

### Music Teacher Directory

- Create and manage music teacher profiles.
- Advertise instruments taught, experience levels, lesson formats, hourly rates, and contact information.
- Search for teachers by instrument, skill level, lesson format, city, and state.
- Connect with teachers through the platform.

## Technology Stack

| Technology | Purpose |
|---|---|
| Node.js | Server-side JavaScript runtime |
| Express.js | Web server and routing |
| MongoDB | Database and persistent storage |
| Handlebars | Server-side HTML templating |
| Express Session | Session management |
| bcrypt | Password hashing |
| Leaflet | Interactive musician discovery maps |
| OpenStreetMap | Map tile provider |
| JavaScript | Client-side interactions and AJAX |
| HTML5 and CSS3 | Page structure and responsive styling |

## Installation and Setup

### Prerequisites

Ensure the following software is installed:

- Node.js version 22.23.5 or higher
- npm
- MongoDB Community Server

MongoDB must be running locally before executing the application or seed script.

### 1. Obtain the Project

Clone the repository:

```bash
git clone https://github.com/zClerigo/BandBridge.git
cd BandBridge
```

Alternatively, extract the submitted project ZIP file and open a terminal in the extracted project directory.

### 2. Install Dependencies

```bash
npm install
```

All required npm dependencies are listed in `package.json`.

### 3. Configure MongoDB

The application uses the following default database configuration:

| Setting | Value |
|---|---|
| MongoDB server | `mongodb://localhost:27017/` |
| Database name | `BandBridge` |

Database settings are located in:

```text
config/settings.js
```

No external database credentials are required for the default local configuration.

### 4. Seed the Database

With MongoDB running, execute:

```bash
npm run seed
```

### 5. Start the Application

```bash
npm start
```

The application will be available at:

**http://localhost:3000**

Open this address in a web browser.

## Test Accounts

The following section lists demonstration accounts for testing the application after running the seed script.

| Account | Email | Password |
|---|---|---|
| Musician 1 | TBD | TBD |
| Musician 2 | TBD | TBD |
| Musician 3 | TBD | TBD |
| Music Teacher | TBD | TBD |

Additional accounts can be created through the registration page.

## Application Navigation

| Page | Route | Purpose |
|---|---|---|
| Home | `/` | Application landing page |
| Register | `/register` | Create a new account |
| Login | `/login` | Sign in |
| My Profile | `/profile` | View and manage musician profile |
| Discovery | `/discovery` | Find musicians and recommendations |
| Posts | `/posts` | Browse and share community updates |
| Messages | `/messages` | Private conversations |
| Collaboration Requests | `/collaboration-requests` | Manage collaboration opportunities |
| Bands | `/bands` | Create and manage bands |
| Jam Sessions | `/jam-sessions` | Organize sessions and rehearsals |
| Calendar | `/jam-sessions/calendar` | View scheduled sessions |
| Notifications | `/notifications` | Manage activity notifications |
| Teachers | `/teachers` | Discover music teachers |
| Blocked Users | `/blocked-users` | Manage blocked accounts |

Certain pages require authentication.

## Compatibility Scoring

BandBridge provides personalized musician recommendations using a weighted compatibility algorithm.

Recommendations consider musician preferences and profile information, including:

- Preferred instruments
- Preferred genres
- Preferred skill levels
- Preferred cities
- Shared collaboration goals
- Shared availability days

The application calculates compatibility scores, excludes the current user from their own recommendations, and ranks musicians from highest to lowest compatibility.

Comparisons are case-insensitive, duplicate preferences are not counted multiple times, and Discovery filters can be applied to recommendation results.

The matching implementation is located in `data/users.js`.

## Application Architecture

BandBridge follows a modular architecture that separates routing, database operations, presentation, and client-side functionality.

```text
BandBridge/
├── config/          # MongoDB and session configuration
├── data/            # Database operations and business logic
├── middleware/      # Authentication middleware
├── public/
│   ├── css/         # Custom application styling
│   └── js/          # Client-side JavaScript and AJAX
├── routes/          # Express route handlers
├── test/            # Automated regression tests
├── views/           # Handlebars templates and layouts
├── app.js           # Application entry point
├── helpers.js       # Shared validation helpers
├── seed.js          # Database seed script
├── package.json     # Dependencies and npm scripts
└── README.md        # Project documentation
```

## Security and Data Integrity

BandBridge incorporates several security and data integrity measures:

- Password hashing with bcrypt.
- Session-based authentication.
- Protected routes and resource-level authorization.
- Server-side input validation.
- Client-side form validation.
- Escaping of user-generated content through Handlebars and safe DOM operations.
- Ownership checks for protected resources.
- Blocking enforcement across contact-related workflows.
- Prevention of duplicate active collaboration requests.
- Controlled error handling.
- Contact-pair synchronization for supported concurrent operations.

Messaging, blocking, and supported collaboration operations use a shared contact-pair queue to coordinate conflicting operations involving the same two users.

The queue operates within a single Node.js process. Multiple application instances and direct database modifications are outside this synchronization guarantee.

## AJAX and Client-Side Functionality

BandBridge uses client-side JavaScript and AJAX to provide interactive functionality, including:

- Interactive musician discovery maps.
- Collaboration request submissions and responses.
- Dynamic validation and error messages.
- Community post interactions.
- Availability management.
- Calendar month navigation without full-page reloads.

Server-side validation remains responsible for enforcing application requirements regardless of client-side validation.

## Testing

To run the Messaging concurrency regression tests, ensure MongoDB is running and execute:

```bash
node --test test/messagingConcurrency.test.js
```

These tests use an isolated database and cover concurrent messaging and blocking behavior.

To check npm dependencies for known security vulnerabilities:

```bash
npm audit
```

### Recommended Manual Testing Workflow

1. Register or sign in using two different accounts.
2. Complete musician profiles and matching preferences.
3. Search for musicians using Discovery filters and recommendations.
4. Exchange direct messages.
5. Create, edit, and delete a community post.
6. Send and respond to collaboration requests.
7. Create a band, invite members, and manage open positions.
8. Submit a band booking inquiry.
9. Create a jam session, invite participants, and update RSVP and attendance.
10. Navigate the jam session calendar.
11. Verify notification delivery and read/unread states.
12. Block and unblock another account and verify contact restrictions.
13. Submit user and content reports.
14. Create a teacher profile and search through the teacher directory.

## Additional Notes

- BandBridge is configured for local development and demonstration using a standalone MongoDB instance.
- Run a single Node.js application process to preserve the contact-pair synchronization guarantees.
- Internet access is required to load OpenStreetMap tiles and externally hosted images.
- All application dependencies should be installed through npm. The `node_modules` directory is not included in the project submission.

## Acknowledgments

BandBridge was developed as a final group project for CS 546: Web Programming I at Stevens Institute of Technology.

The project demonstrates full-stack web development through database integration, server-side rendering, authentication, authorization, CRUD operations, AJAX, client-side interactivity, and collaborative application design.
