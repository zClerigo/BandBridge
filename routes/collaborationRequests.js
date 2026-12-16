// This file is implemented by Pratiksha Dadhania.
import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { collaborationRequestsData, notificationsData } from '../data/index.js';
import { requireAuthentication } from '../middleware/authentication.js';

const router = Router();

router.use(requireAuthentication, (req, res, next) => {
    const userId = req.session?.user?.id;

    if (typeof userId !== 'string') {
        return res.status(401).json({
            error: "Please log in to access collaboration requests."
        });
    }

    if (!ObjectId.isValid(userId)) {
        return res.status(401).json({
            error: "Please log in to access collaboration requests."
        });
    }

    res.set('Cache-Control', 'private, no-store');

    next();
});

function formatRequest(request) {
    let bandId = null;

    if (request.bandId) {
        bandId = request.bandId.toString();
    }

    return {
        _id: request._id.toString(),
        senderId: request.senderId.toString(),
        recipientId: request.recipientId.toString(),
        bandId: bandId,
        collaborationType: request.collaborationType,
        genres: request.genres,
        roleNeeded: request.roleNeeded,
        location: request.location,
        availability: request.availability,
        message: request.message,
        informationRequest: request.informationRequest ?? "",
        additionalInformation: request.additionalInformation ?? "",
        status: request.status,
        createdAt: request.createdAt.toISOString(),
        updatedAt: request.updatedAt.toISOString()
    };
}

function formatRequestStatus(status) {
    if (status === "pending") {
        return "Pending";
    }

    if (status === "accepted") {
        return "Accepted";
    }

    if (status === "declined") {
        return "Declined";
    }

    if (status === "needs_info") {
        return "More Information Requested";
    }

    return status;
}

function formatRequestDate(date) {
    return new Date(date).toLocaleString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: "America/New_York",
        timeZoneName: "short"
    });
}

async function formatRequestWithNames(request) {
    const formattedRequest = formatRequest(request);

    formattedRequest.senderName = await collaborationRequestsData.getRequestUserName(
        formattedRequest.senderId
    );

    formattedRequest.recipientName = await collaborationRequestsData.getRequestUserName(
        formattedRequest.recipientId
    );

    formattedRequest.statusLabel = formatRequestStatus(formattedRequest.status);

    formattedRequest.createdAtLabel = formatRequestDate(formattedRequest.createdAt);

    formattedRequest.updatedAtLabel = formatRequestDate(formattedRequest.updatedAt);

    return formattedRequest;
}

function handleRequestError(res, e) {
    const message = typeof e === 'string' ? e : e?.message;

    if (message === "An active collaboration request already exists.") {
        return res.status(409).json({ error: message });
    }

    if (message === "This collaboration request has already been finalized.") {
        return res.status(409).json({ error: message });
    }

    if (message === "Collaboration requests are unavailable between these users.") {
        return res.status(403).json({ error: message });
    }

    if (
        message === "Request not found or you do not have permission to view it." ||
        message === "Request not found, already finalized, or you do not have permission to respond." ||
        message === "Unable to find the recipient." ||
        message === "Request not found or you cannot provide additional information." ||
        message === "Band not found."
    ) {
        return res.status(404).json({ error: message });
    }

    if (message === "You do not have permission to send requests for this band.") {
        return res.status(403).json({ error:message });
    }

    const validationMessages = [
        "Invalid collaboration type.",
        "A maximum of 10 genres is allowed.",
        "Each genre cannot exceed 50 characters.",
        "Duplicate genres are not allowed.",
        "Instrument cannot exceed 100 characters.",
        "Invalid skill level.",
        "City cannot exceed 100 characters.",
        "Invalid US state abbreviation.",
        "A maximum of 21 availability slots is allowed.",
        "Duplicate or overlapping availability slots are not allowed.",
        "Message cannot exceed 1000 characters.",
        "You cannot send a collaboration request to yourself.",
        "At least one genre is required.",
        "Role information is required.",
        "Role information must be an object.",
        "Role information cannot be an array.",
        "Location information is required.",
        "Location information must be an object.",
        "Location information cannot be an array.",
        "At least one availability time is required.",
        "Availability information is required.",
        "Availability information must be an object.",
        "Availability slot cannot be an array.",
        "Please enter a valid day of the week.",
        "Start time must be in HH:MM format.",
        "End time must be in HH:MM format.",
        "End time must be after the start time.",
        "The message must be a string.",
        "Invalid collaboration request status."
    ];

    if (validationMessages.includes(message)) {
        return res.status(400).json({ error: message });
    }

    const validationFields = [
        "Sender ID",
        "Recipient ID",
        "Band ID",
        "Request ID",
        "User ID",
        "Collaboration type",
        "Genre",
        "Instrument",
        "Skill level",
        "City",
        "State",
        "Day",
        "Start time",
        "End time",
        "Status",
        "Information request",
        "Additional information"
    ];

    if (typeof message === 'string') {
        for (const field of validationFields) {
            if (message.toLowerCase().startsWith(field.toLowerCase())) {
                return res.status(400).json({
                    error: "Please check the information provided."
                });
            }
        }
    }

    console.error("Collaboration request error:", e);

    return res.status(500).json({
        error: "Unable to process the collaboration request."
    });
}

router.get('/', async (req, res) => {
    try {
        const userId = req.session.user.id;

        const sentRequests = await collaborationRequestsData.findRequestsBySender(userId);

        const receivedRequests = await collaborationRequestsData.findRequestsByRecipient(userId);

        const formattedSentRequests = [];

        for (const request of sentRequests) {
            formattedSentRequests.push(await formatRequestWithNames(request));
        }

        const formattedReceivedRequests = [];

        for (const request of receivedRequests) {
            formattedReceivedRequests.push(await formatRequestWithNames(request));
        }

        return res.render('collaborationRequests/listRequests', {
            title: "Collaboration Requests",
            sentRequests: formattedSentRequests,
            receivedRequests: formattedReceivedRequests
        });
    } catch (e) {
        return handleRequestError(res, e);
    }
});

router.get('/new/:recipientId', async (req, res) => {
    try {
        const userId = req.session.user.id;
        const recipientId = req.params.recipientId;

        if (!ObjectId.isValid(recipientId)) {
            return res.status(400).json({
                error: "Invalid recipient ID."
            });
        }

        if (new ObjectId(recipientId).equals(userId)) {
            return res.status(400).json({
                error: "You cannot send a collaboration request to yourself."
            });
        }

        const recipientName = await collaborationRequestsData.getRequestUserName(
            recipientId, true
        );

        if (!(await collaborationRequestsData.canContactForCollaboration(
            userId,
            recipientId
        ))) {
            throw new Error("Collaboration requests are unavailable between these users.");
        }

        return res.render('collaborationRequests/createRequest', {
            title: "Create Collaboration Request",
            recipientId: recipientId,
            recipientName: recipientName,
            eligibleBands: await collaborationRequestsData.getEligibleBands(userId)
        });
    } catch (e) {
        return handleRequestError(res, e);
    }
});

router.post('/', async (req, res) => {
    if (!req.is('application/json')) {
        return res.status(415).json({
            error: "JSON request body is required."
        });
    }

    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return res.status(400).json({
            error: "Collaboration request information is required."
        });
    }

    try {
        const senderId = req.session.user.id;

        const {
            recipientId,
            bandId = null,
            collaborationType,
            genres,
            roleNeeded,
            location,
            availability,
            message = ""
        } = req.body;

        const newRequest = await collaborationRequestsData.createCollaborationRequest(
            senderId,
            recipientId,
            bandId,
            collaborationType,
            genres,
            roleNeeded,
            location,
            availability,
            message
        );
        await notificationsData.notify(
            newRequest.recipientId,
            newRequest.senderId,
            'collaboration_request',
            `${req.session.user.firstName} ${req.session.user.lastName} sent you a collaboration request.`,
            newRequest._id
        );

        return res.status(201).json(formatRequest(newRequest));

    } catch (e) {
        return handleRequestError(res, e);
    }
});

router.get('/:requestId', async (req, res) => {
    try {
        const userId = req.session.user.id;
        const requestId = req.params.requestId;

        const request = await collaborationRequestsData.findCollaborationRequestById(
            requestId,
            userId
        );

        const canContact = ["pending", "needs_info"].includes(request.status) &&
            await collaborationRequestsData.canContactForCollaboration(
                request.senderId,
                request.recipientId
            );

        const canRespond =
            canContact &&
            request.recipientId.equals(userId) &&
            ["pending", "needs_info"].includes(request.status);

        const canProvideInformation =
            canContact &&
            request.senderId.equals(userId) &&
            request.status === "needs_info";

        return res.render('collaborationRequests/viewRequest', {
            title: "View Collaboration Request",
            request: await formatRequestWithNames(request),
            canRespond: canRespond,
            canProvideInformation: canProvideInformation
        });
    } catch (e) {
        return handleRequestError(res, e);
    }
});

router.patch('/:requestId/status', async (req, res) => {
    if (!req.is('application/json')) {
        return res.status(415).json({
            error: "JSON request body is required."
        });
    }

    if (!req.body) {
        return res.status(400).json({
            error: "Request status is required."
        });
    }

    if (typeof req.body !== 'object') {
        return res.status(400).json({
            error: "Request status is required."
        });
    }

    if (Array.isArray(req.body)) {
        return res.status(400).json({
            error: "Request status is required."
        });
    }

    try {
        const recipientId = req.session.user.id;
        const requestId = req.params.requestId;
        const status = req.body.status;
        const informationRequest = req.body.informationRequest;

        const updatedRequest = await collaborationRequestsData.updateCollaborationRequestStatus(
            requestId,
            recipientId,
            status,
            informationRequest
        );
        await notificationsData.notify(
            updatedRequest.senderId,
            updatedRequest.recipientId,
            'collaboration_request',
            `${req.session.user.firstName} ${req.session.user.lastName} ${updatedRequest.status === "needs_info" ? "requested more information about" : updatedRequest.status} your collaboration request.`,
            updatedRequest._id
        );

        return res.status(200).json(formatRequest(updatedRequest));

    } catch (e) {
        return handleRequestError(res, e);
    }
});

router.patch('/:requestId/additional-information', async (req, res) => {
    if (!req.is('application/json')) {
        return res.status(415).json({
            error: "JSON request body is required."
        });
    }

    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return res.status(400).json({
            error: "Additional information is required."
        });
    }

    try {
        const senderId = req.session.user.id;
        const requestId = req.params.requestId;
        const additionalInformation = req.body.additionalInformation;

        const updatedRequest = await collaborationRequestsData.provideAdditionalInformation(
            requestId,
            senderId,
            additionalInformation
        );
        await notificationsData.notify(
            updatedRequest.recipientId,
            updatedRequest.senderId,
            'collaboration_request',
            `${req.session.user.firstName} ${req.session.user.lastName} provided additional information for a collaboration request.`,
            updatedRequest._id
        );

        return res.status(200).json(formatRequest(updatedRequest));
    } catch (e) {
        return handleRequestError(res, e);
    }
});

export function handleCollaborationRequestBodyError(error, req, res, next) {
    if (error.type === "entity.parse.failed") {
        return res.status(400).json({
            error: "Invalid request body."
        });
    }

    if (error.type === "entity.too.large") {
        return res.status(413).json({
            error: "Request body is too large."
        });
    }

    next(error);
}

export default router;
