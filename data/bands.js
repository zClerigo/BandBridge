// This file is implemented by Pratiksha Dadhania.

import { getCollection } from '../config/mongoCollections.js';
import { validateString, validateObjectId } from '../helpers.js';
import { isBlockedBetween } from './userSafety.js';
import { runForContactPair } from './contactPairQueue.js';
import { ObjectId } from 'mongodb';


const bands = getCollection('bands');
const users = getCollection('users');

const validSkillLevels = [
    "Beginner",
    "Intermediate",
    "Professional"
];

const validPositionStatuses = [
    "open",
    "filled"
];

const validStateCodes = new Set(
    "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ")
);

export class BandError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function validateText(value, name, maxlength) {
    value = validateString(value, name);

    if (value.length > maxlength) {
        throw new BandError(
            400,
            `${name} cannot exceed ${maxlength} characters.`
        );
    }
    return value;
}

function validateBandDetails(details) {
    if (!details) {
        throw new BandError(400, "Band details are required.");
    }

    if (typeof details !== "object") {
        throw new BandError(400, "Band details must be an object.");
    }

    if (Array.isArray(details)) {
        throw new BandError(400, "Band details cannot be an array.");
    }

    const name = validateText(details.name, "Band name", 100);

    const description = validateText(
        details.description, "Description", 2000
    );

    if (!Array.isArray(details.genres)) {
        throw new BandError(400, "Genres must be an array");
    }

    const genreCount = details.genres.length;

    if (genreCount < 1 || genreCount > 10) {
        throw new BandError(400, "Provide between 1 and 10 genres.");
    }

    const genres = details.genres.map(
        genre => validateText(genre, "Genre", 50)
    );

    if (new Set(genres.map(genre => genre.toLowerCase())).size !== genres.length) {
        throw new BandError(400, "Duplicate genres are not allowed.");
    }

    const city = validateText(
        details.location?.city, "City", 100
    );

    const state = validateText(
        details.location?.state, "State", 2
    ).toUpperCase();

    if (!validStateCodes.has(state)) {
        throw new BandError(400, "Invalid US state abbreviation.");
    }

    return {
        name,
        description,
        genres,
        location: { city, state }
    };
}

export async function createBand(userId, details, role) {
    userId = validateObjectId(userId, "User ID");
    details = validateBandDetails(details);
    role = validateText(role, "Role", 100);

    const userCollection = await users();

    const user = await userCollection.findOne({
        _id: userId
    });

    if (!user) {
        throw new BandError(404, "User not found.");
    }

    const createdAt = new Date();

    const newBand = {
        ...details,
        createdBy: userId,
        members: [{
            userId: userId,
            role: role,
            joinedAt: createdAt
        }],
        openPositions: [],
        invitations: [],
        gigs: [],
        updates: [],
        createdAt: createdAt,
        updatedAt: createdAt
    };

    const bandCollection = await bands();
    const insertInfo = await bandCollection.insertOne(newBand);

    if (!insertInfo.acknowledged || !insertInfo.insertedId) {
        throw new BandError(500, "Unable to create the band.");
    }

    newBand._id = insertInfo.insertedId;

    return newBand;
}

export async function getAllBands() {
    const bandCollection = await bands();

    const allBands = await bandCollection
        .find({}, { projection: { invitations: 0 } })
        .sort({ createdAt: -1 })
        .toArray();

    return allBands;
}

export async function getBandById(bandId, viewerId = null) {
    bandId = validateObjectId(bandId, "Band ID");

    if (viewerId !== null) {
        viewerId = validateObjectId(viewerId, "Viewer ID");
    }

    const bandCollection = await bands();

    const band = await bandCollection.findOne({
        _id: bandId
    });

    if (!band) {
        throw new BandError(404, "Band not found");
    }

    if (!viewerId || !band.createdBy.equals(viewerId)) {
        band.invitations = (band.invitations ?? []).filter(
            invitation => viewerId &&
                invitation.userId.equals(viewerId)
        );
    }

    return band;
}

export async function getBandsByMember(userId) {
    userId = validateObjectId(userId, "User ID");

    const bandCollection = await bands();

    return await bandCollection.find(
        { "members.userId": userId },
        { "projection": { invitations: 0 } }
    ).sort({ createdAt: -1 }).toArray();
}

async function requireBandCreator(bandId, userId) {
    const band = await getBandById(bandId, userId);

    if (!band.createdBy.equals(userId)) {
        throw new BandError(403, "Only the band creator can perform this action.");
    }

    return band;
}

export async function updateBand(bandId, userId, details) {
    bandId = validateObjectId(bandId, "Band ID");
    userId = validateObjectId(userId, "User ID");
    details = validateBandDetails(details);

    await requireBandCreator(bandId, userId);

    const bandCollection = await bands();

    return await bandCollection.findOneAndUpdate(
        {
            _id: bandId,
            createdBy: userId
        },
        {
            $set: {
                ...details,
                updatedAt: new Date()
            }
        },
        { returnDocument: 'after' }
    );
}

export async function inviteBandMember(bandId, userId, invitedUserId, role) {
    bandId = validateObjectId(bandId, "Band ID");
    userId = validateObjectId(userId, "User ID");
    invitedUserId = validateObjectId(invitedUserId, "Invited user ID");
    role = validateText(role, "Role", 100);

    await requireBandCreator(bandId, userId);

    if (userId.equals(invitedUserId)) {
        throw new BandError(400, "You cannot invite yourself.");
    }

    return runForContactPair(userId, invitedUserId, async () => {
        const userCollection = await users();

        const invitedUser = await userCollection.findOne({
            _id: invitedUserId
        });

        if (!invitedUser) {
            throw new BandError(404, "Invited musician not found.");
        }

        if (await isBlockedBetween(
            userId.toString(), invitedUserId.toString()
        )) {
            throw new BandError(403, "Band invitation is unavailable.");
        }

        const bandCollection = await bands();

        const result = await bandCollection.updateOne(
            {
                _id: bandId,
                createdBy: userId,
                "members.userId": { $ne: invitedUserId },
                "invitations.userId": { $ne: invitedUserId }
            },
            {
                $push: {
                    invitations: {
                        userId: invitedUserId,
                        role: role,
                        invitedAt: new Date()
                    }
                },
                $set: { updatedAt: new Date() }
            }
        );

        if (!result.matchedCount) {
            throw new BandError(
                409, "Musician is already a member or has a pending invitation."
            );
        }
    });
}

export async function getBandInvitations(userId) {
    userId = validateObjectId(userId, "User ID");

    const bandCollection = await bands();

    return await bandCollection.find(
        { "invitations.userId": userId },
        {
            projection: {
                name: 1,
                createdBy: 1,
                invitations: {
                    $elemMatch: { userId: userId }
                }
            }
        }
    ).toArray();
}

export async function respondToBandInvitation(
    bandId, userId, status
) {
    bandId = validateObjectId(bandId, "Band ID");
    userId = validateObjectId(userId, "User ID");

    if (!["accepted", "declined"].includes(status)) {
        throw new BandError(400, "Invalid invitation response.");
    }

    const band = await getBandById(bandId, userId);

    const invitation = band.invitations.find(
        invitation => invitation.userId.equals(userId)
    );

    if (!invitation) {
        throw new BandError(404, "Invitation not found.");
    }

    return runForContactPair(band.createdBy, userId, async () => {
        const bandCollection = await bands();

        const updates = {
            $pull: {
                invitations: { userId: userId }
            },
            $set: {
                updatedAt: new Date()
            }
        };

        if (status === "accepted") {
            if (await isBlockedBetween(
                band.createdBy.toString(), userId.toString()
            )) {
                throw new BandError(403, "Band invitation is unavailable.");
            }

            updates.$push = {
                members: {
                    userId: userId,
                    role: invitation.role,
                    joinedAt: new Date()
                }
            };
        }

        const result = await bandCollection.updateOne(
            {
                _id: bandId,
                "invitations.userId": userId,
                "members.userId": { $ne: userId }
            },
            updates
        );

        if (!result.matchedCount) {
            throw new BandError(409, "Invitation is no longer available.");
        }
    });
}

export async function updateMemberRole(
    bandId, userId, memberId, role
) {
    bandId = validateObjectId(bandId, "Band ID");
    userId = validateObjectId(userId, "User ID");
    memberId = validateObjectId(memberId, "Member ID");
    role = validateText(role, "Role", 100);

    await requireBandCreator(bandId, userId);

    const bandCollection = await bands();

    const result = await bandCollection.updateOne(
        {
            _id: bandId,
            createdBy: userId,
            "members.userId": memberId
        },
        {
            $set: {
                "members.$.role": role,
                updatedAt: new Date()
            }
        }
    );

    if (!result.matchedCount) {
        throw new BandError(404, "Band member not found.");
    }
}

export async function removeBandMember(bandId, userId, memberId) {
    bandId = validateObjectId(bandId, "Band ID");
    userId = validateObjectId(userId, "User ID");
    memberId = validateObjectId(memberId, "Member ID");

    await requireBandCreator(bandId, userId);

    if (userId.equals(memberId)) {
        throw new BandError(400, "The band creator cannot be removed.");
    }

    const bandCollection = await bands();

    const result = await bandCollection.updateOne(
        {
            _id: bandId,
            createdBy: userId,
            "members.userId": memberId
        },
        {
            $pull: {
                members: { userId: memberId }
            },
            $set: { updatedAt: new Date() }
        }
    );

    if (!result.matchedCount) {
        throw new BandError(404, "Band member not found.");
    }
}

export async function addOpenPosition(
    bandId, userId, instrument, skillLevel
) {
    bandId = validateObjectId(bandId, "Band ID");
    userId = validateObjectId(userId, "User ID");

    instrument = validateText(instrument, "Instrument", 100);

    if (!validSkillLevels.includes(skillLevel)) {
        throw new BandError(400, "Invalid skill level.");
    }

    await requireBandCreator(bandId, userId);

    const bandCollection = await bands();

    const result = await bandCollection.updateOne(
        {
            _id: bandId,
            createdBy: userId,
            "openPositions.instrument": { $ne: instrument }
        },
        {
            $push: {
                openPositions: {
                    instrument: instrument,
                    skillLevel: skillLevel,
                    status: "open"
                }
            },
            $set: { updatedAt: new Date() }
        },
        {
            collation: { locale: "en", strength: 2 }
        }
    );

    if (!result.matchedCount) {
        throw new BandError(409, "This position already exists.");
    }
}

export async function updateOpenPosition(
   bandId, userId, instrument, skillLevel, status
) {
    bandId = validateObjectId(bandId, "Band ID");
    userId = validateObjectId(userId, "User ID");

    instrument = validateText(instrument, "Instrument", 100);

    if (!validSkillLevels.includes(skillLevel)) {
        throw new BandError(400, "Invalid skill level.");
    }

    if (!validPositionStatuses.includes(status)) {
        throw new BandError(400, "Invalid position status.");
    }

    await requireBandCreator(bandId, userId);

    const bandCollection = await bands();

    const result = await bandCollection.updateOne(
        {
            _id: bandId,
            createdBy: userId,
            "openPositions.instrument": instrument
        },
        {
            $set: {
                "openPositions.$.skillLevel": skillLevel,
                "openPositions.$.status": status,
                updatedAt: new Date()
            }
        },
        {
            collation: { locale: "en", strength: 2}
        }
    );

    if (!result.matchedCount) {
        throw new BandError(404, "Position not found");
    }
}

export async function removeOpenPosition(
    bandId, userId, instrument
) {
    bandId = validateObjectId(bandId, "Band ID");
    userId = validateObjectId(userId, "User ID");

    instrument = validateText(instrument, "Instrument", 100);

    await requireBandCreator(bandId, userId);

    const bandCollection = await bands();

    const result = await bandCollection.updateOne(
        {
            _id: bandId,
            createdBy: userId,
            "openPositions.instrument": instrument
        },
        {
            $pull: {
                openPositions: { instrument: instrument }
            },
            $set: { updatedAt: new Date() }
        },
        {
            collation: { locale: "en", strength: 2}
        }
    );
    if (!result.matchedCount) {
        throw new BandError(404, "Position not found");
    }

}

export async function addBandGig(
    bandId, userId, title, venue, date, description
) {
    bandId = validateObjectId(bandId, "Band ID");
    userId = validateObjectId(userId, "User ID");

    title = validateText(title, "Gig title", 100);
    venue = validateText(venue, "Venue", 200);
    date = validateText(date, "Date", 10);
    description = validateText(description, "Description", 1000);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw new BandError(400, "Invalid date formate.");
    }

    const gigDate = new Date(date + "T00:00:00Z");

    if (Number.isNaN(gigDate.getTime()) ||
    gigDate.toISOString().slice(0, 10) !== date) {
        throw new BandError(400, "Invalid gig date.");
    }

    await requireBandCreator(bandId, userId);

    const newGig = {
        _id: new ObjectId(),
        title: title,
        venue: venue,
        date: date,
        description: description
    };

    const bandCollection = await bands();

    await bandCollection.updateOne(
        {
            _id: bandId,
            createdBy: userId
        },
        {
            $push: { gigs: newGig },
            $set: { updatedAt: new Date() }
        }
    );

    return newGig;
}

export async function addBandUpdate(
    bandId, userId, content) {
    bandId = validateObjectId(bandId, "Band ID");
    userId = validateObjectId(userId, "User ID");

    content = validateText(content, "Update", 2000);

    await requireBandCreator(bandId, userId);

    const newUpdate = {
        _id: new ObjectId(),
        content: content,
        createdAt: new Date()
    };

    const bandCollection = await bands();

    await bandCollection.updateOne(
        {
            _id: bandId,
            createdBy: userId
        },
        {
            $push: { updates: newUpdate },
            $set: { updatedAt: new Date() }
        }
    );

    return newUpdate;
}

export async function shareBandUpdate(
    bandId, userId, sourceBandId, updateId
) {
    bandId = validateObjectId(bandId, "Band ID");
    userId = validateObjectId(userId, "User ID");
    sourceBandId = validateObjectId(sourceBandId, "Source band ID");
    updateId = validateObjectId(updateId, "Update ID");

    await requireBandCreator(bandId, userId);

    if (bandId.equals(sourceBandId)) {
        throw new BandError(400, "You cannot share your own band's update.");
    }

    const sourceBand = await getBandById(sourceBandId);

    const sourceUpdate = (sourceBand.updates ?? []).find(
        update => update._id.equals(updateId)
    );

    if (!sourceUpdate) {
        throw new BandError(404, "Update not found.");

    }

    const shareUpdate = {
        _id: new ObjectId(),
        content: sourceUpdate.content,
        sourceBandId: sourceBandId,
        sourceBandName: sourceBand.name,
        sourceUpdateId: updateId,
        createdAt: new Date()
    };

    const bandCollection = await bands();

    const result = await bandCollection.updateOne(
        {
            _id: bandId,
            createdBy: userId,
            "updates.sourceUpdateId": { $ne: updateId }
        },
        {
            $push: { updates: shareUpdate },
            $set: { updatedAt: new Date() }
        }

    );

    if (!result.matchedCount) {
        throw new BandError(409, "This update has already been shared.");
    }

    return shareUpdate;
}
