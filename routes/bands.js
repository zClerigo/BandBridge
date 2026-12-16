//This file is implemented by Pratiksha Dadhania.

import { Router } from 'express';
import { bandsData, users, messaging, userSafety, notificationsData } from '../data/index.js';
import { validateString } from '../helpers.js';

const router = Router();

async function notifyAboutBand(req, bandId, recipientId, type, buildMessage) {
    try {
        const band = await bandsData.getBandById(bandId, req.session.user.id);
        const name = req.session.user.firstName + ' ' + req.session.user.lastName;
        await notificationsData.notify(recipientId || band.createdBy, req.session.user.id, type, buildMessage(band, name), band._id);
    } catch (e) {
        console.error('Unable to send band notification.', e);
    }
}

function getBandDetails(body) {
    return {
        name: body.name,
        description: body.description,
        genres: typeof body.genres === "string"
            ? body.genres.split(",")
            : body.genres,
        location: {
            city: body.city,
            state: body.state
        }
    };
}

function formatBand(band) {
    return {
        ...band,
        _id: band._id.toString(),
        createdBy: band.createdBy.toString(),
        genreList: band.genres.join(", ")
    };
}

router.get('/', async (req, res) => {
    const userId = req.session.user.id;

    const allBands = await bandsData.getAllBands();
    const myBands = await bandsData.getBandsByMember(userId);
    const invitations = await bandsData.getBandInvitations(userId);

    res.render('bands/index', {
        title: 'Bands',
        bands: allBands.map(formatBand),
        myBands: myBands.map(formatBand),
        invitations: invitations.map(band => ({
            _id: band._id.toString(),
            name: band.name,
            role: band.invitations[0].role
        }))
    });
});

router.get('/new', (req, res) => {
    res.render('bands/create', {
        title: 'Create a Band'
    });
});

router.post('/', async(req, res) => {
    const userId = req.session.user.id;
    const body = req.body ?? {};

    const details = getBandDetails(body);

    const band = await bandsData.createBand(
        userId, details, body.role
    );

    res.redirect(303, `/bands/${band._id}`);
});

router.get('/:bandId', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;

    const band = await bandsData.getBandById(bandId, userId);

    const isCreator = band.createdBy.toString() === userId;

    const musicians = await users.getMusiciansByFilters({});

    const memberIds = band.members.map(
        member => member.userId.toString()
    );

    const invitedIds = (band.invitations ?? []).map(
        invitation => invitation.userId.toString()
    );

    const members = band.members.map(member => {
        const memberId = member.userId.toString();

        const musician = musicians.find(
            musician => musician._id === memberId
        );

        return {
            userId: memberId,
            firstName: musician?.firstName ?? "Unknown",
            lastName: musician?.lastName ?? "",
            role: member.role,
            isCreator: member.userId.equals(band.createdBy)
        };
    });

    const contactIds = await userSafety.getUnblockedContactIds(
        userId,
        musicians.map(musician => musician._id)
            .filter(id => id !== userId)
    );

    const availableMusicians = musicians.filter(
        musician =>
            contactIds.has(musician._id) &&
        !memberIds.includes(musician._id) &&
        !invitedIds.includes(musician._id)
    );

    const today = new Date().toLocaleDateString("en-CA", {
        timeZone: "America/New_York"
    });

    const gigs = band.gigs ?? [];

    const upcomingGigs = gigs.filter(
        gig => gig.date >= today
    ).sort((a, b) => a.date.localeCompare(b.date));

    const pastGigs = gigs.filter(
        gig => gig.date < today
    ).sort((a, b) => b.date.localeCompare(a.date));

    const myBands = await bandsData.getBandsByMember(userId);

    const shareableBands = myBands.filter(
        items =>
            items.createdBy.toString() === userId &&
        !items._id.equals(band._id)
    ).map(formatBand);

    const updates = (band.updates ?? []).map(update => ({
        ...update,
        _id:update._id.toString(),
        sourceBandId: update.sourceBandId?.toString(),
        createdAt: update.createdAt.toLocaleDateString()
    })).reverse();

    res.render('bands/detail', {
        title: band.name,
        band: formatBand(band),
        members: members,
        isCreator: isCreator,
        availableMusicians: isCreator ? availableMusicians : [],
        upcomingGigs: upcomingGigs,
        pastGigs: pastGigs,
        updates: updates,
        shareableBands: shareableBands,
        canBook: !isCreator &&
            !band.members.some(member => member.userId.toString() === userId) &&
            contactIds.has(band.createdBy.toString())
    });
});

router.post('/:bandId/edit', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;

    const details = getBandDetails(req.body ?? {});

    await bandsData.updateBand(bandId, userId, details);

    res.redirect(303, `/bands/${bandId}`);
});

router.post('/:bandId/invite', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;
    const body = req.body ?? {};

    await bandsData.inviteBandMember(
        bandId, userId, body.invitedUserId, body.role
    );

    await notifyAboutBand(req, bandId, body.invitedUserId, 'band_invite',
        (band, name) => name + ' invited you to join ' + band.name + ' as ' + String(body.role).trim() + '.');

    res.redirect(303, `/bands/${bandId}`);
});

router.post('/:bandId/invitations/respond', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;
    const body = req.body ?? {};

    await bandsData.respondToBandInvitation(
        bandId, userId, body.status
    );

    await notifyAboutBand(req, bandId, null, 'band_invite',
        (band, name) => name + (body.status === 'accepted' ? ' accepted' : ' declined') + ' your invitation to join ' + band.name + '.');

    res.redirect(303, '/bands');
});

router.post('/:bandId/members/:memberId/role', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;
    const memberId = req.params.memberId;
    const body = req.body ?? {};

    await bandsData.updateMemberRole(
        bandId, userId, memberId, body.role
    );

    res.redirect(303, `/bands/${bandId}`);
});

router.post('/:bandId/members/:memberId/remove', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;
    const memberId = req.params.memberId;

    await bandsData.removeBandMember(
        bandId, userId, memberId
    );

    res.redirect(303, `/bands/${bandId}`);
});

router.post('/:bandId/positions', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;
    const body = req.body ?? {};

    await bandsData.addOpenPosition(
        bandId, userId, body.instrument, body.skillLevel
    );

    res.redirect(303, `/bands/${bandId}`);
});

router.post('/:bandId/positions/edit', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;
    const body = req.body ?? {};

    await bandsData.updateOpenPosition(
        bandId, userId, body.instrument,
        body.skillLevel, body.status
    );

    res.redirect(303, `/bands/${bandId}`);
});

router.post('/:bandId/positions/remove', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;
    const body = req.body ?? {};

    await bandsData.removeOpenPosition(
        bandId, userId, body.instrument
    );

    res.redirect(303, `/bands/${bandId}`);
});

router.post('/:bandId/gigs', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;
    const body = req.body ?? {};

    await bandsData.addBandGig(
        bandId, userId, body.title,
        body.venue, body.date, body.description
    );

    res.redirect(303, `/bands/${bandId}`);
});

router.post('/:bandId/updates', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;
    const body = req.body ?? {};

    await bandsData.addBandUpdate(
        bandId, userId, body.content
    );

    res.redirect(303, `/bands/${bandId}`);
});

router.post('/:bandId/updates/:updateId/share', async (req, res) => {
    const userId = req.session.user.id;
    const sourceBandId = req.params.bandId;
    const updateId = req.params.updateId;
    const body = req.body ?? {};

    await bandsData.shareBandUpdate(
        body.destinationBandId, userId, sourceBandId, updateId
    );

    res.redirect(303, `/bands/${body.destinationBandId}`);
});

router.post('/:bandId/book', async (req, res) => {
    const userId = req.session.user.id;
    const bandId = req.params.bandId;
    const body = req.body ?? {};

    const band = await bandsData.getBandById(bandId, userId);

    const bookingDetails = validateString(
        body.bookingDetails, "Booking details"
    );

    if (bookingDetails.length > 1500) {
        throw new bandsData.BandError(400, "Booking details cannot exceed 1500 characters.");
    }

    const recipientId = band.createdBy.toString();

    if (recipientId === userId ||
        band.members.some(member => member.userId.toString() === userId)) {
        throw new bandsData.BandError(400, "You cannot book your own band.");

    }

    const message = `Booking inquiry for ${band.name}:\n\n${bookingDetails}`;

    await messaging.sendMessage(userId, recipientId, message);

    const senderName = req.session.user.firstName + ' ' + req.session.user.lastName;
    await notificationsData.notify(recipientId, userId, 'booking',
        senderName + ' sent a booking inquiry for ' + band.name + '.', null);

    res.redirect(303, `/messages/${recipientId}`);
});

router.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    let status = 500;
    let message = "Unable to complete the band request.";

    if (typeof error === "string") {
        status = 400;
        message = error;
    } else if (
        Number.isInteger(error.status) &&
        error.status >= 400 &&
        error.status <= 499
    ) {
        status = error.status;
        message = error.message;
    } else {
        console.error(error);
    }

    res.status(status).render('bands/error', {
        title: 'Band Error',
        error: message
    });
});

export default router;