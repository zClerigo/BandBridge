import bcrypt from 'bcrypt';
import { ObjectId } from 'mongodb';
import { bcryptCost, normalizeEmail } from '../data/credentials.js';
import { checkSessionInput } from '../data/jamSessions.js';
import { checkTeacherInput } from '../data/teachers.js';
import { validateLocation } from '../helpers.js';
import { locations, musicians, password } from './catalog.js';

const dayInMs = 86_400_000;
const place = (area) => {
  const { city, state } = locations[area];
  return { city, state };
};
const slots = (entries) => entries.map(([day, startTime, endTime]) => ({ day, startTime, endTime }));
const dateString = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0')
].join('-');

export async function buildSeedData(now, appOrigin) {
  const ago = (days) => new Date(now.getTime() - days * dayInMs);
  const dateAfter = (days) => dateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
  const monthDay = (offset, day) => dateString(new Date(now.getFullYear(), now.getMonth() + offset, day));
  const accounts = await Promise.all(musicians.map(async (musician, index) => {
    const { firstName, lastName, area, instruments, genres, skillLevel, bio, interests, equipment, goals } = musician;
    const partner = musicians[(index + 5) % musicians.length];
    return {
      _id: new ObjectId(),
      firstName,
      lastName,
      email: normalizeEmail(`${firstName}.${lastName}@example.com`),
      hashedPassword: await bcrypt.hash(password, bcryptCost),
      location: validateLocation(locations[area]),
      musicianProfile: {
        profilePicture: '',
        instruments, genres, skillLevel, bio, interests, equipment,
        collaborationGoals: goals,
        availability: slots(musician.slots),
        availabilityNotes: 'Local time. Please confirm the rehearsal time by message.',
        favorites: index === 0 ? {
          albums: ['The Record', 'Summerteeth'], songs: ['Seventeen'], artists: ['Big Thief', 'Japanese Breakfast']
        } : { albums: [], songs: [], artists: [] }
      },
      matchingPreferences: {
        preferredInstruments: index === 0 ? ['Bass', 'Drums', 'Keys'] : partner.instruments,
        preferredGenres: genres,
        preferredSkillLevels: index === 0 ? ['Intermediate', 'Professional'] : [partner.skillLevel],
        preferredCities: index === 0 ? ['Hoboken', 'Jersey City', 'Weehawken'] : [locations[partner.area].city]
      },
      blockedUsers: [],
      createdAt: ago(120 - index),
      updatedAt: ago(20)
    };
  }));
  const people = new Map(accounts.map((user) => [user.firstName.toLowerCase(), user]));
  function person(name) {
    const user = people.get(name);
    if (!user) throw new Error(`Unknown seed musician ${name}.`);
    return user;
  }
  const userId = (name) => person(name)._id;
  for (const [by, target] of [['maya', 'jordan'], ['rowan', 'caleb'], ['caleb', 'rowan']]) {
    person(by).blockedUsers.push(userId(target));
  }

  function band(name, owner, area, genres, description, members, positions, invite, gig, update) {
    return {
      _id: new ObjectId(), name, createdBy: userId(owner), location: place(area), genres, description,
      members: members.map(([member, role]) => ({ userId: userId(member), role, joinedAt: ago(76) })),
      openPositions: positions.map(([instrument, skillLevel, status]) => ({ instrument, skillLevel, status })),
      invitations: invite.map(([member, role]) => ({ userId: userId(member), role, invitedAt: ago(4) })),
      gigs: [{ _id: new ObjectId(), title: gig[0], venue: gig[1], date: dateAfter(gig[2]), description: gig[3] }],
      updates: [{ _id: new ObjectId(), content: update, createdAt: ago(6) }],
      createdAt: ago(76), updatedAt: ago(4)
    };
  }
  const hudson = band('Hudson Static', 'maya', 'hoboken', ['Indie', 'Rock'],
    'Guitar-led indie quartet building a three-song live set and a recording demo.',
    [['maya', 'Lead vocals and guitar'], ['felix', 'Percussion'], ['amara', 'Violin']],
    [['Bass', 'Professional', 'open'], ['Drums', 'Intermediate', 'open'], ['Violin', 'Professional', 'filled']],
    [['quinn', 'Backing vocals']], ['Riverfront Soundcheck', 'Riverfront Arts Studio', 12, 'An all-ages twenty-minute set.'],
    'We moved the bridge in Lantern Song up a bar. Bring your marked charts on Saturday.');
  const lantern = band('Lantern Room Trio', 'diego', 'weehawken', ['Jazz', 'Latin'],
    'A portable piano trio playing bossa standards and acoustic arrangements at gallery openings.',
    [['diego', 'Piano and bandleader'], ['sofia', 'Tenor sax'], ['caleb', 'Bass']],
    [['Percussion', 'Intermediate', 'open'], ['Bass', 'Professional', 'filled']],
    [['samir', 'Guest percussion']], ['Gallery Late Set', 'Lantern Gallery', 19, 'Two quiet sets with a short interval.'],
    'The gallery has a house piano. Bring a small amp and a stand light.');
  const lowline = band('Lowline Workshop', 'nia', 'newark', ['R&B', 'Hip-Hop'],
    'An experimental rhythm collective that turns song sketches into live grooves.',
    [['nia', 'Drums and bandleader'], ['maya', 'Guest vocals'], ['caleb', 'Bass and keys']],
    [['Keys', 'Intermediate', 'open'], ['Drums', 'Intermediate', 'filled']],
    [['ivy', 'Guest keys']], ['Beat Sketches Live', 'Brick Room', 25, 'A workshop showing featuring three new arrangements.'],
    'Send a thirty-second keyboard idea before we choose the live set.');
  const wire = band('Wire Weather', 'avery', 'brooklyn', ['Electronic', 'Indie'],
    'Brooklyn synth project working acoustic instruments into a small hardware rig.',
    [['avery', 'Synth and live sequencing'], ['quinn', 'Bass'], ['rowan', 'Guitar']],
    [['Vocals', 'Intermediate', 'open'], ['Guitar', 'Intermediate', 'filled']],
    [['maya', 'Guest vocals']], ['Patch and Play', 'Signal Loft', 37, 'A live-looping showcase with a shared backline.'],
    'We have a spare DI and a short opening slot if someone wants to sing a guest part.');
  const bands = [hudson, lantern, lowline, wire];

  const threads = [
    ['maya', 'leo', 2, [
      'I sent the Hudson Static demo. Would you try a bass line that leaves space under the verse?',
      'Absolutely. I can keep the verse to roots and open up the chorus with eighth notes.',
      'Perfect. Can we run the last chorus twice at Saturday rehearsal?',
      'Yes. I will bring the bass and a small DI.',
      'Great, I saved a chart for you.'
    ]],
    ['lena', 'maya', 3, [
      'Booking inquiry for Hudson Static:\n\nCould your band play a twenty-minute acoustic set for the Riverfront Arts evening?',
      'We can make that work. Do you have a vocal mic and two DI inputs?',
      'Yes, and we can do a line check half an hour before doors.',
      'That works. I will send a stage plot with our instrument list.'
    ]],
    ['maya', 'diego', 5, [
      'Booking inquiry for Lantern Room Trio:\n\nWould the trio be free to play two quiet sets at an independent record launch?',
      'That sounds right for us. What time does the room open?',
      'Doors at seven. A piano and a small PA are already booked.',
      'I can hold the date provisionally until we confirm the backline.'
    ]],
    ['nia', 'maya', 6, [
      'We need a guide vocal for the beat sketch. Could you record the second verse?',
      'Yes. Send a version with two bars of count-in.',
      'I will export it at 92 bpm and put a harmony reference on a separate track.',
      'Thanks. I will bring both dry stems and a rough mix.'
    ]],
    ['maya', 'jordan', 22, [
      'Do you have a copy of the open-mic sign-up sheet?',
      'I took a photo of the time slots. The early spots are still open.',
      'Thanks, I will check with the venue about the stage setup.'
    ]],
    ['sofia', 'diego', 4, [
      'Can we start the gallery set with a bossa rather than a ballad?',
      'Yes. Let us try Blue Courtyard in D minor.',
      'I will mark the ending in my chart.',
      'Great. We can test the ending at the rehearsal.'
    ]],
    ['avery', 'quinn', 7, [
      'The hardware rig is sending a click on output four. Can you hear it on your pack?',
      'Yes. Keep the click there and put a lighter guide in the rehearsal recording.',
      'I have saved that routing as Patch and Play.',
      'Thanks. I will send a bass take over the weekend.'
    ]],
    ['felix', 'amara', 8, [
      'I want to try brushes under the violin pickup. Does that work for you?',
      'Yes. I can leave the first eight bars unaccompanied.',
      'Great. I will mark the entrance at bar nine.',
      'If it feels crowded we can switch to cajon.'
    ]]
  ];
  const messages = threads.flatMap(([first, second, days, lines]) =>
    lines.map((content, index) => ({
      _id: new ObjectId(),
      senderId: userId(index % 2 === 0 ? first : second),
      recipientId: userId(index % 2 === 0 ? second : first),
      content,
      createdAt: new Date(ago(days).getTime() + index * 35 * 60_000)
    })));

  const postDetails = [
    ['maya', 'Hudson Static is looking for a bassist for a three-song indie set. Rehearsals are in Hoboken on Tuesday evenings.', 'riverfront.png', [['leo', 'I can bring a DI and run the demo at the next rehearsal.'], ['felix', 'I have a spare speaker cable for the room.']]],
    ['lena', 'The Riverfront Arts evening has room for one acoustic opener. Send an example of a stripped-down set.', '', [['amara', 'Could a violin and vocal duo fit the early slot?']]],
    ['diego', 'Lantern Room Trio is playing two quiet sets at Lantern Gallery. We are starting with a bossa.', 'lantern.png', [['sofia', 'I have the D minor chart ready.'], ['caleb', 'I can make the early line check.']]],
    ['nia', 'I have a stack of 92 bpm sketches ready for Lowline Workshop. Who wants to help build the bridges?', '', [['maya', 'I can try a vocal counterline.'], ['ivy', 'I will bring a simple keys patch.']]],
    ['quinn', 'Looking for a Jersey City rehearsal room with a small bass amp and a good vocal monitor.', '', [['leo', 'Check the rooms by the PATH station. Some include a DI.']]],
    ['maya', 'Our first Hudson Static practice take is in the can. Does anyone have a good technique for tracking guitar and vocals together?', '', [['amara', 'Try separating the mic patterns instead of moving the performers far apart.'], ['lena', 'A quiet monitor mix helped me when we recorded that way.']]],
    ['felix', 'What brushes do you like on coated heads for a very quiet indie set?', '', [['nia', 'Light wire brushes work for me. Try circles close to the rim.']]],
    ['sofia', 'I am running a slow jazz standards practice for players learning to improvise. Bring a chart you know well.', '', [['samir', 'Do you need light hand percussion?']]],
    ['ivy', 'I learned how to use a metronome for offbeat accompaniment. Any recommendations for simple pop songs to try?', '', [['lena', 'Try a two-chord groove first and sing the chorus separately.']]],
    ['caleb', 'I have an open bass overdub slot this Friday for a local beatmaker.', '', [['nia', 'I have a short loop we can use as a starting point.']]],
    ['avery', 'Wire Weather is putting together a live hardware set. We could use guest vocals on the opener.', '', [['maya', 'I would love to hear a rough version.'], ['quinn', 'I can make a version without the guide melody.']]],
    ['amara', 'I am testing softer violin overdubs. Happy to trade a short arrangement for notes on the mix.', '', [['noelle', 'I would be interested in pairing it with a quiet cello part.']]],
    ['rowan', 'My home rehearsal recordings get harsh when I double guitars. How do you choose the second tone?', '', [['avery', 'Try a slightly cleaner second sound so the lines stay distinct.']]],
    ['samir', 'I am organizing a rhythm workshop with short call-and-response exercises for new players.', '', [['tessa', 'Could a beginner bass player sit in?']]],
    ['tessa', 'First punk practice went well. I am looking for ways to keep time between louder sections.', '', [['quinn', 'Practice the transitions alone first, then add the drums.']]],
    ['noelle', 'Does anyone near Philadelphia trade short remote cello and violin tracks for student films?', '', [['amara', 'I can send a short stem for a test.']]],
    ['jordan', 'I found an old recording of an open-mic set. Most of the space was filled by the room sound.', '', [['miles', 'Room sound can make a simple acoustic take feel more lived in.']]],
    ['miles', 'I am returning to trumpet after a break and would like a few ideas for a gentle practice routine.', '', [['sofia', 'Keep early sessions short and leave a day between harder practice blocks.']]]
  ];
  const posts = postDetails.map(([author, content, media, comments], index) => {
    const likes = [2, 5, 9, 12].slice(0, index === 0 ? 4 : index % 5)
      .map((offset) => accounts[(index + offset) % accounts.length]._id)
      .filter((id) => !id.equals(userId(author)));
    const createdAt = ago(2 + index);
    return {
      _id: new ObjectId(), authorId: userId(author), content, createdAt, updatedAt: createdAt, likes,
      mediaUrl: media ? new URL(`/public/demo/${media}`, appOrigin).href : '',
      comments: comments.map(([commenter, text], commentIndex) => ({
        userId: userId(commenter), content: text, createdAt: new Date(createdAt.getTime() + (commentIndex + 1) * 3_600_000)
      }))
    };
  });

  const requestDetails = [
    ['maya', 'leo', hudson, 'Band Formation', 'Bass', 'Professional', 'pending', 'Would you try out for Hudson Static at Saturday rehearsal?'],
    ['leo', 'maya', null, 'Recording', 'Vocals', 'Intermediate', 'needs_info', 'Can you sing a short chorus on a bass-led demo?', 'What key and reference track should I practice with?'],
    ['maya', 'amara', hudson, 'Recording', 'Violin', 'Professional', 'accepted', 'Please add a sustained violin part to the live demo.'],
    ['nia', 'maya', lowline, 'Rehearsal', 'Vocals', 'Intermediate', 'accepted', 'Could you run the guide vocal with Lowline Workshop?'],
    ['maya', 'felix', hudson, 'Rehearsal', 'Drums', 'Intermediate', 'needs_info', 'Can you lead a drum run-through before soundcheck?', 'Is there a kit in the room and how many microphones can we use?'],
    ['quinn', 'maya', null, 'Jam Session', 'Guitar', 'Intermediate', 'pending', 'Want to trade ideas for a slower indie jam?'],
    ['maya', 'caleb', lowline, 'Recording', 'Bass', 'Professional', 'declined', 'Could you send a bass take this week?'],
    ['diego', 'sofia', lantern, 'Rehearsal', 'Saxophone', 'Professional', 'accepted', 'Can you lead the melody in the gallery run-through?'],
    ['avery', 'quinn', wire, 'Rehearsal', 'Bass', 'Intermediate', 'pending', 'Can you join a rehearsal for Patch and Play?'],
    ['ivy', 'lena', null, 'Other', 'Piano', 'Professional', 'declined', 'Would you try out a pop arrangement with me this week?'],
    ['tessa', 'rowan', null, 'Jam Session', 'Guitar', 'Intermediate', 'pending', 'I have two simple bass riffs for a short practice.'],
    ['maya', 'diego', null, 'Recording', 'Keys', 'Professional', 'pending', 'Can you record a spare keyboard lead for our EP?', 'Is the part improvised? When are stems due?', 'Please improvise over the last eight bars. A rough stem by Friday is fine.']
  ];
  const collaborationRequests = requestDetails.map(([sender, recipient, band, collaborationType, instrument, skillLevel,
    status, message, informationRequest = '', additionalInformation = ''], index) => {
    const account = person(sender);
    const historical = status === 'accepted' && band;
    return {
      _id: new ObjectId(), senderId: account._id, recipientId: userId(recipient), bandId: band?._id ?? null,
      collaborationType, genres: band?.genres ?? account.musicianProfile.genres, roleNeeded: { instrument, skillLevel },
      location: band?.location ?? { city: account.location.city, state: account.location.state },
      availability: account.musicianProfile.availability, message, informationRequest, additionalInformation, status,
      createdAt: historical ? ago(75) : ago(37 - index),
      updatedAt: historical ? ago(68) : ago(12 - index / 2)
    };
  });

  const sessionDetails = [
    ['maya', 'Hudson Static demo playback', 'Rehearsal', monthDay(-1, 8), 'hoboken', hudson, 2, [['amara', 'going', true], ['felix', 'declined', false]]],
    ['nia', 'Lowline rhythm lab', 'Rehearsal', monthDay(-1, 19), 'newark', lowline, 3, [['maya', 'going', true], ['caleb', 'maybe', false]]],
    ['maya', 'Saturday Indie Jam', 'Jam Session', dateAfter(0), 'hoboken', null, null, [['leo', 'going'], ['ivy', 'pending'], ['felix', 'maybe']]],
    ['maya', 'Hudson Static set rehearsal', 'Rehearsal', dateAfter(8), 'hoboken', hudson, null, [['leo', 'going'], ['felix', 'maybe'], ['amara', 'declined']]],
    ['diego', 'Gallery rehearsal', 'Rehearsal', monthDay(1, 7), 'weehawken', lantern, 7, [['sofia', 'going'], ['caleb', 'going'], ['maya', 'pending']]],
    ['maya', 'Advancing Lantern Song', 'Jam Session', monthDay(1, 16), 'jersey', null, null, [['amara', 'maybe'], ['quinn', 'going']]],
    ['avery', 'Patch and Play technical rehearsal', 'Rehearsal', monthDay(1, 24), 'brooklyn', wire, null, [['quinn', 'going'], ['maya', 'pending']]],
    ['felix', 'Brushes and acoustic guitars', 'Jam Session', dateAfter(-3), 'hoboken', null, null, [['maya', 'going', true], ['rowan', 'maybe', false]]],
    ['sofia', 'Bossa and ballads', 'Jam Session', monthDay(0, 16), 'union', null, null, [['diego', 'going'], ['lena', 'maybe']]],
    ['quinn', 'Low-volume bass clinic', 'Jam Session', dateAfter(13), 'jersey', null, null, [['tessa', 'going'], ['ivy', 'pending'], ['maya', 'declined']]],
    ['maya', 'Violin layer overdub', 'Rehearsal', monthDay(1, 9), 'hoboken', hudson, 2, [['amara', 'going'], ['felix', 'pending']]]
  ];
  const jamSessions = sessionDetails.map(([host, title, sessionType, date, area, band, request, attendees], index) => {
    const startTime = index === 2 ? '13:00' : '18:30';
    const endTime = index === 2 ? '16:00' : '20:30';
    const start = new Date(`${date}T${startTime}:00`);
    const end = new Date(`${date}T${endTime}:00`);
    return {
      _id: new ObjectId(), hostId: userId(host),
      ...checkSessionInput({
        title, sessionType, date, ...place(area), startTime, endTime,
        venueName: area === 'hoboken' ? 'Riverfront Arts Studio' : 'Community Rehearsal Room',
        description: `Bring your own charts for ${title.toLowerCase()}. We will start with a soundcheck.`,
        bandId: band?._id, collaborationRequestId: collaborationRequests[request]?._id
      }),
      attendees: attendees.map(([name, rsvpStatus, attended = null]) => ({ userId: userId(name), rsvpStatus, attended })),
      createdAt: new Date(Math.min(ago(10).getTime(), start.getTime() - 5 * dayInMs)),
      updatedAt: end < now ? end : ago(1)
    };
  });

  const notifications = [];
  function alert(recipient, sender, type, message, relatedId, link, isRead, createdAt) {
    notifications.push({
      _id: new ObjectId(), recipientId: userId(recipient), senderId: userId(sender),
      type, message, relatedId, link, isRead, createdAt
    });
  }
  const latestMessage = (first, second) => messages.findLast((item) =>
    item.senderId.equals(userId(first)) && item.recipientId.equals(userId(second)));
  for (const [recipient, sender, isRead] of [['maya', 'leo', false], ['maya', 'nia', false], ['quinn', 'avery', true],
    ['diego', 'sofia', false], ['amara', 'felix', true], ['leo', 'maya', true]]) {
    const message = latestMessage(sender, recipient);
    alert(recipient, sender, 'message', `${person(sender).firstName} sent you a message.`, message._id,
      `/messages/${message.senderId}`, isRead, message.createdAt);
  }
  for (const [sender, recipient, band] of [['lena', 'maya', hudson], ['maya', 'diego', lantern]]) {
    const booking = messages.find((item) => item.senderId.equals(userId(sender)) &&
      item.recipientId.equals(userId(recipient)) && item.content.startsWith('Booking inquiry'));
    alert(recipient, sender, 'booking', `${person(sender).firstName} sent a booking inquiry for ${band.name}.`, null,
      `/messages/${userId(sender)}`, sender === 'maya', booking.createdAt);
  }
  for (const [index, recipient, sender, message, isRead, isInitial] of [
    [0, 'leo', 'maya', 'Maya invited you to try out for Hudson Static.', false, true],
    [1, 'maya', 'leo', 'Leo sent you a request to sing on a demo.', true, true],
    [1, 'leo', 'maya', 'Maya asked for the key and reference track.', false],
    [2, 'maya', 'amara', 'Amara accepted your violin recording request.', true],
    [3, 'nia', 'maya', 'Maya accepted the Lowline rehearsal request.', true],
    [4, 'maya', 'felix', 'Felix asked for more rehearsal details.', false],
    [5, 'maya', 'quinn', 'Quinn sent you a jam request.', false, true],
    [6, 'maya', 'caleb', 'Caleb declined your bass recording request.', true],
    [11, 'diego', 'maya', 'Maya supplied additional recording details.', false]
  ]) {
    const request = collaborationRequests[index];
    alert(recipient, sender, 'collaboration_request', message, request._id,
      `/collaboration-requests/${request._id}`, isRead, isInitial ? request.createdAt : request.updatedAt);
  }
  for (const [recipient, sender, target, isRead] of [['maya', 'avery', wire, false], ['quinn', 'maya', hudson, false],
    ['ivy', 'nia', lowline, true], ['samir', 'diego', lantern, false]]) {
    alert(recipient, sender, 'band_invite', `${person(sender).firstName} invited you to join ${target.name}.`, target._id,
      `/bands/${target._id}`, isRead, ago(4));
  }
  for (const [index, recipient, sender, detail, isRead] of [
    [0, 'amara', 'maya', 'invited you to', true],
    [2, 'maya', 'leo', 'RSVP’d Going to', false],
    [2, 'ivy', 'maya', 'invited you to', false],
    [3, 'maya', 'felix', 'RSVP’d Maybe to', false],
    [4, 'maya', 'diego', 'invited you to', false],
    [6, 'maya', 'avery', 'invited you to', true]
  ]) {
    const session = jamSessions[index];
    alert(recipient, sender, 'jam_session', `${person(sender).firstName} ${detail} "${session.title}".`, session._id,
      `/jam-sessions/${session._id}`, isRead, index === 0 ? new Date(session.createdAt.getTime() + 3_600_000) : ago(1));
  }

  const reports = [
    ['maya', 'jordan', null, 'Repeated unsolicited contact', 'The open-mic conversation continued after I asked to leave it there.'],
    ['ivy', 'avery', 10, 'Misleading gig information', 'The invitation listed an unpaid rehearsal as a paid show in an earlier version.'],
    ['quinn', 'caleb', 9, 'Unclear paid offer', 'The rate and use of the recording were not explained in the overdub listing.'],
    ['lena', 'rowan', null, 'Inappropriate interaction', 'The account repeatedly posted promotional material in an unrelated lesson thread.']
  ].map(([reporter, reported, postIndex, reason, description]) => ({
    _id: new ObjectId(), reporterId: userId(reporter), reportedUserId: userId(reported),
    reportedContentId: posts[postIndex]?._id ?? null, contentType: postIndex === null ? 'user' : 'post',
    reason, description, status: 'pending', createdAt: ago(1)
  }));

  const teachers = [
    ['lena', 'Vocals, Piano', ['Beginner', 'Intermediate'], ['In person', 'Online'], '65', 'Start with vocal warmups and work through a song you choose. Optional piano accompaniment and simple charts are included.'],
    ['diego', 'Piano, Keys', ['Intermediate', 'Professional'], ['In person'], '85', 'Learn chord voicings, bossa accompaniment, and practical ways to rehearse a small combo.'],
    ['sofia', 'Saxophone', ['Beginner', 'Intermediate', 'Professional'], ['In person', 'Online'], '75', 'Tenor and alto lessons covering sound, transcribing, improvisation, and preparing a short jazz set.'],
    ['amara', 'Violin', ['Beginner', 'Intermediate'], ['Online'], '70', 'Build a relaxed bow technique and make a clear practice plan using a mix of classical and indie material.'],
    ['leo', 'Bass, Drums', ['Beginner', 'Intermediate'], ['In person'], '55', 'Build a steady pocket with simple bass lines, drum grooves, and exercises based on songs you already enjoy.'],
    ['noelle', 'Cello', ['Intermediate', 'Professional'], ['Online'], '80', 'Explore expressive phrasing and remote recording technique through short pieces and original cello arrangements.']
  ].map(([name, instruments, skillLevels, lessonFormats, hourlyRate, description], index) => ({
    _id: new ObjectId(), userId: userId(name),
    ...checkTeacherInput({
      instruments, skillLevels, lessonFormats, hourlyRate, description,
      city: person(name).location.city, state: person(name).location.state,
      contactEmail: `${name}.lessons@example.com`, contactPhone: `201-555-01${20 + index}`
    }),
    createdAt: ago(34), updatedAt: ago(7)
  }));

  return { users: accounts, bands, messages, posts, collaborationRequests, jamSessions, notifications, reports, teachers };
}
