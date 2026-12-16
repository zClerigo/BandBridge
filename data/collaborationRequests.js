// This file is implemented by Pratiksha Dadhania.
import { ObjectId } from 'mongodb';
import { getCollection } from '../config/mongoCollections.js';
import { validateString } from '../helpers.js';
import { isBlockedBetween, UserSafetyError } from './userSafety.js';
import { runForContactPair } from './contactPairQueue.js';

const collaborationRequests = getCollection('collaborationRequests');
const users = getCollection('users');
const bands = getCollection('bands');

let collaborationRequestIndex;

function ensureCollaborationRequestIndex(collection) {
    collaborationRequestIndex ??= collection.createIndex(
        {
            senderId: 1,
            recipientId: 1,
            bandId: 1,
            collaborationType: 1
        },
        {
            name: "unique_active_collaboration_request",
            unique: true,
            partialFilterExpression: {
                status: {
                    $in: ["pending", "needs_info"]
                }
            }
        }
    ).catch((error) => {
        collaborationRequestIndex = undefined;
        throw error;
    });

    return collaborationRequestIndex;
}

export async function canContactForCollaboration(senderId, recipientId) {
    try {
        return !(await isBlockedBetween(
            senderId.toString(),
            recipientId.toString()
        ));
    } catch (error) {
        if (error instanceof UserSafetyError && error.status === 404) {
            return false;
        }

        throw error;
    }
}

function validateId(id, name) {
    id = validateString(id, name);

    if (!ObjectId.isValid(id)) {
        throw new Error(`${name} is not a valid ObjectId.`);
    }

    return new ObjectId(id);
}

export async function createCollaborationRequest(
    senderId,
    recipientId,
    bandId,
    collaborationType,
    genres,
    roleNeeded,
    location,
    availability,
    message = ""

) {
    senderId = validateId(senderId, "Sender ID");
    recipientId = validateId(recipientId, "Recipient ID");

    if (senderId.equals(recipientId)) {
        throw new Error("You cannot send a collaboration request to yourself.");
    }

    if (bandId !== null) {
        bandId = validateId(bandId, "Band ID");
    }

    collaborationType = validateString(
        collaborationType, "Collaboration type"
    );

    const validCollaborationTypes = [
        "Jam Session",
        "Rehearsal",
        "Band Formation",
        "Recording",
        "Other"
    ];

    if (!validCollaborationTypes.includes(collaborationType)) {
        throw new Error("Invalid collaboration type.");
    }

    if (!Array.isArray(genres) || genres.length === 0) {
        throw new Error("At least one genre is required.");
    }

    if (genres.length > 10) {
        throw new Error("A maximum of 10 genres is allowed.");
    }
    genres = genres.map((genre) => validateString(genre, "Genre"));

    if (genres.some(genre => genre.length > 50)) {
        throw new Error("Each genre cannot exceed 50 characters.");
    }

    if (new Set(genres.map(genre => genre.toLowerCase())).size !== genres.length) {
        throw new Error("Duplicate genres are not allowed.");
    }

    if (!roleNeeded) {
        throw new Error("Role information is required.");
    }

    if (typeof roleNeeded !== 'object') {
        throw new Error("Role information must be an object.");
    }

    if (Array.isArray(roleNeeded)) {
        throw new Error("Role information cannot be an array.");
    }

    roleNeeded = {
        instrument: validateString(roleNeeded.instrument, "Instrument"),
        skillLevel: validateString(roleNeeded.skillLevel, "Skill level")
    };

    if (roleNeeded.instrument.length > 100) {
        throw new Error("Instrument cannot exceed 100 characters.");
    }

    const validSkillLevels = [
        "Beginner",
        "Intermediate",
        "Professional"
    ];

    if (!validSkillLevels.includes(roleNeeded.skillLevel)) {
        throw new Error("Invalid skill level.");
    }

    if (!location) {
        throw new Error("Location information is required.");
    }

    if (typeof location !== 'object') {
        throw new Error("Location information must be an object.");
    }

    if (Array.isArray(location)) {
        throw new Error("Location information cannot be an array.");
    }

    location = {
        city: validateString(location.city, "City"),
        state: validateString(location.state, "State").toUpperCase()
    };

    if (location.city.length > 100) {
        throw new Error("City cannot exceed 100 characters.");
    }

    const validStateCodes = new Set(
        "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ")
    );

    if (!validStateCodes.has(location.state)) {
        throw new Error("Invalid US state abbreviation.");
    }

    if (!Array.isArray(availability) || availability.length === 0) {
        throw new Error("At least one availability time is required.");
    }

    if (availability.length > 21) {
        throw new Error("A maximum of 21 availability slots is allowed.");
    }

    const validDays = [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday"
    ];

    const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

    const validateAvailability = [];

    for (const slot of availability) {
        if (!slot) {
            throw new Error("Availability information is required.");
        }

        if (typeof slot !== 'object') {
            throw new Error("Availability information must be an object.");
        }

        if (Array.isArray(slot)) {
            throw new Error("Availability slot cannot be an array.");
        }

        const day = validateString(slot.day, "Day");
        const startTime = validateString(slot.startTime, "Start time");
        const endTime = validateString(slot.endTime, "End time");

        if (!validDays.includes(day)) {
            throw new Error("Please enter a valid day of the week.");
        }

        if (!validTime.test(startTime)) {
            throw new Error("Start time must be in HH:MM format.");
        }

        if (!validTime.test(endTime)) {
            throw new Error("End time must be in HH:MM format.");
        }

        if (startTime >= endTime) {
            throw new Error("End time must be after the start time.");
        }

        if (validateAvailability.some(existingSlot =>
            existingSlot.day === day &&
            startTime < existingSlot.endTime &&
            endTime > existingSlot.startTime
        )) {
            throw new Error("Duplicate or overlapping availability slots are not allowed.");
        }

        validateAvailability.push({
            day: day,
            startTime: startTime,
            endTime: endTime
        });
    }
    availability = validateAvailability;

    if (typeof message !== 'string') {
        throw new Error("The message must be a string.");
    }
    message = message.trim();

    if (message.length > 1000) {
        throw new Error("Message cannot exceed 1000 characters.");
    }

    const userCollection = await users();

    const sender = await userCollection.findOne({
        _id: senderId
    });

    if (!sender) {
        throw new Error("Unable to find the sender.");
    }

    const recipient = await userCollection.findOne({
        _id: recipientId
    });

    if (!recipient) {
        throw new Error("Unable to find the recipient.");
    }

    return runForContactPair(senderId, recipientId, async () => {
        if (!(await canContactForCollaboration(senderId, recipientId))) {
            throw new Error("Collaboration requests are unavailable between these users.");
        }

        if (bandId !== null) {
            const bandsCollection = await bands();

            const band = await bandsCollection.findOne({
                _id: bandId
            });

            if (!band) {
                throw new Error("Band not found.");
            }

            const isCreator = band.createdBy.equals(senderId);

            const isMember = band.members.some(
                (member) => member.userId.equals(senderId)
            );

            if (!isCreator && !isMember) {
                throw new Error("You do not have permission to send requests for this band.");
            }
        }

        const createdAt = new Date();

        const newRequest = {
            senderId: senderId,
            recipientId: recipientId,
            bandId: bandId,
            collaborationType: collaborationType,
            genres: genres,
            roleNeeded: roleNeeded,
            location: location,
            availability: availability,
            message: message,
            informationRequest: "",
            additionalInformation: "",
            status: "pending",
            createdAt: createdAt,
            updatedAt: createdAt
        };

        const requestCollection = await collaborationRequests();

        await ensureCollaborationRequestIndex(requestCollection);

        let insertInfo;

        try {
            insertInfo = await requestCollection.insertOne(newRequest);
        } catch (error) {
            if (error.code === 11000 &&
                error.keyPattern?.senderId === 1 &&
                error.keyPattern?.recipientId === 1 &&
                error.keyPattern?.bandId === 1 &&
                error.keyPattern?.collaborationType === 1) {
                throw new Error("An active collaboration request already exists.");
            }

            throw error;
        }

        if (!insertInfo.acknowledged || !insertInfo.insertedId) {
            throw new Error("Unable to create the collaboration request.");
        }

        newRequest._id = insertInfo.insertedId;

        return newRequest;
    });
}

export async function findCollaborationRequestById(requestId, userId, { allowMissing = false } = {}) {
    requestId = validateId(requestId, "Request ID");
    userId = validateId(userId, "User ID");

    const requestCollection = await collaborationRequests();
    const request = await requestCollection.findOne({
        _id: requestId,
        $or: [
            { senderId: userId },
            { recipientId: userId }
        ]
    });

    if (!request && !allowMissing) {
        throw new Error("Request not found or you do not have permission to view it.");
    }

    return request;
}

export async function findRequestsBySender(senderId) {
    senderId = validateId(senderId, "Sender ID");

    const requestCollection = await collaborationRequests();

    const sentRequests = await requestCollection
        .find({ senderId: senderId })
        .sort({ createdAt: -1 })
        .toArray();

    return sentRequests;
}

export async function findRequestsByRecipient(recipientId) {
    recipientId = validateId(recipientId, "Recipient ID");

    const requestCollection = await collaborationRequests();

    const receivedRequests = await requestCollection
        .find({ recipientId: recipientId })
        .sort({ createdAt: -1 })
        .toArray();

    return receivedRequests;
}

export async function updateCollaborationRequestStatus(
    requestId,
    recipientId,
    status,
    informationRequest = ""
) {
    requestId = validateId(requestId, "Request ID");
    recipientId = validateId(recipientId, "Recipient ID");
    status = validateString(status, "Status");

    const validStatuses = [
        "accepted",
        "declined",
        "needs_info"
    ];

    if (!validStatuses.includes(status)) {
        throw new Error("Invalid collaboration request status.");
    }

    const requestUpdates = {
        status: status,
        updatedAt: new Date()
    };

    if (status === "needs_info") {
        informationRequest = validateString(
            informationRequest, "Information request"
        );

        if (informationRequest.length > 1000) {
            throw new Error("Information request cannot exceed 1000 characters.");
        }

        requestUpdates.informationRequest = informationRequest;
        requestUpdates.additionalInformation = "";
    }

    const requestCollection = await collaborationRequests();

    const request = await requestCollection.findOne({
        _id: requestId,
        recipientId: recipientId
    });

    if (!request) {
        throw new Error("Request not found, already finalized, or you do not have permission to respond.");
    }

    return runForContactPair(request.senderId, request.recipientId, async () => {
        const activeRequest = await requestCollection.findOne({
            _id: requestId,
            recipientId: recipientId,
            status: {
                $in: ["pending", "needs_info"]
            }
        });

        if (activeRequest && !(await canContactForCollaboration(
            activeRequest.senderId,
            activeRequest.recipientId
        ))) {
            throw new Error("Collaboration requests are unavailable between these users.");
        }

        requestUpdates.updatedAt = new Date();

        const updatedRequest = activeRequest && await requestCollection.findOneAndUpdate(
            {
                _id: requestId,
                recipientId: recipientId,
                status: {
                    $in: ["pending", "needs_info"]
                }
            },
            {
                $set: requestUpdates
            },
            {
                returnDocument: 'after'
            }
        );

        if (!updatedRequest) {
            const finalizedRequest = await requestCollection.findOne({
                _id: requestId,
                recipientId: recipientId,
                status: {
                    $in: ["accepted", "declined"]
                }
            });

            if (finalizedRequest) {
                throw new Error("This collaboration request has already been finalized.");
            }
        }

        if (!updatedRequest) {
            throw new Error("Request not found, already finalized, or you do not have permission to respond.");
        }

        return updatedRequest;
    });
}

export async function provideAdditionalInformation(
    requestId,
    senderId,
    additionalInformation
) {
    requestId = validateId(requestId, "Request ID");
    senderId = validateId(senderId, "Sender ID");

    additionalInformation = validateString(
        additionalInformation, "Additional information"
    );

    if (additionalInformation.length > 1000) {
        throw new Error("Additional information cannot exceed 1000 characters.");
    }

    const requestCollection = await collaborationRequests();

    const request = await requestCollection.findOne({
        _id: requestId,
        senderId: senderId
    });

    if (!request) {
        throw new Error("Request not found or you cannot provide additional information.");
    }

    return runForContactPair(request.senderId, request.recipientId, async () => {
        const activeRequest = await requestCollection.findOne({
            _id: requestId,
            senderId: senderId,
            status: "needs_info"
        });

        if (!activeRequest) {
            throw new Error("Request not found or you cannot provide additional information.");
        }

        if (!(await canContactForCollaboration(
            activeRequest.senderId,
            activeRequest.recipientId
        ))) {
            throw new Error("Collaboration requests are unavailable between these users.");
        }

        const updatedRequest = await requestCollection.findOneAndUpdate(
            {
                _id: requestId,
                senderId: senderId,
                status: "needs_info"
            },
            {
                $set: {
                    additionalInformation: additionalInformation,
                    status: "pending",
                    updatedAt: new Date()
                }
            },
            {
                returnDocument: 'after'
            }
        );

        if (!updatedRequest) {
            throw new Error("Request not found or you cannot provide additional information.");
        }

        return updatedRequest;
    });
}

export async function getRequestUserName(userId, requireExisting = false) {
    userId = validateId(userId, "User ID");

    const userCollection = await users();

    const user = await userCollection.findOne(
        {_id: userId},
        {
            projection: {
                firstName: 1,
                lastName: 1,
                _id: 0
            }
        }
    );

    if (!user && requireExisting) {
        throw new Error("Unable to find the recipient.");
    }

    if (!user) {
        return "Unknown musician";
    }

    let firstName = "";
    let lastName = "";

    if (typeof user.firstName === "string") {
        firstName = user.firstName.trim();
    }

    if (typeof user.lastName === "string") {
        lastName = user.lastName.trim();
    }

    const fullName = `${firstName} ${lastName}`.trim();

    if (!fullName) {
        return "Unknown musician";
    }

    return fullName;
}


export async function getEligibleBands(userId) {
    userId = validateId(userId, "User ID");

    const bandCollection = await bands();

    const eligibleBands = await bandCollection.find(
        {
            $or: [
                { createdBy: userId },
                { "members.userId": userId }
            ]
        },
        { projection: { name: 1 } }
    ).sort({ name: 1 }).toArray();

    return eligibleBands.map(band => ({
        _id: band._id.toString(),
        name: band.name
    }));
}
