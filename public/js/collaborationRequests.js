// This file is implemented by Pratiksha Dadhania

const createRequestForm = document.getElementById("createRequestForm");
const availabilityContainer = document.getElementById("availabilityContainer");
const addAvailabilityButton = document.getElementById("addAvailabilityButton");
const requestError = document.getElementById("requestError");

const requestActions = document.getElementById("requestActions");
const acceptRequestButton = document.getElementById("acceptRequestButton");
const declineRequestButton = document.getElementById("declineRequestButton");
const requestInfoButton = document.getElementById("requestInfoButton");
const informationRequest = document.getElementById("informationRequest");
const additionalInformationForm = document.getElementById("additionalInformationForm");

let availabilityCount = 0;

if (addAvailabilityButton && availabilityContainer) {
    addAvailabilityButton.addEventListener("click", () => {

        if (availabilityContainer.querySelectorAll(".availability-slot").length >= 21) {
            requestError.textContent = "A maximum of 21 availability slots is allowed.";
            return;
        }

        requestError.textContent = "";

        availabilityCount++;

        const newSlot = availabilityContainer.querySelector(".availability-slot").cloneNode(true);

        const dayInput = newSlot.querySelector("#day");
        const startTimeInput = newSlot.querySelector("#startTime");
        const endTimeInput = newSlot.querySelector("#endTime");

        dayInput.value = "";
        startTimeInput.value = "";
        endTimeInput.value = "";

        dayInput.id = `day-${availabilityCount}`;
        startTimeInput.id = `startTime-${availabilityCount}`;
        endTimeInput.id = `endTime-${availabilityCount}`;

        newSlot.querySelector('label[for="day"]').htmlFor = dayInput.id;
        newSlot.querySelector('label[for="startTime"]').htmlFor = startTimeInput.id;
        newSlot.querySelector('label[for="endTime"]').htmlFor = endTimeInput.id;

        const removeAvailabilityButton = document.createElement("button");

        removeAvailabilityButton.type = "button";
        removeAvailabilityButton.textContent = "Remove Availability";

        removeAvailabilityButton.addEventListener("click", () => {
            newSlot.remove();
        });

        newSlot.appendChild(removeAvailabilityButton);
        availabilityContainer.appendChild(newSlot);
    });
}

async function readRequestResponse(response, fallbackMessage) {
    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error(fallbackMessage);
    }

    if (!response.ok) {
        throw new Error(
            typeof result?.error === "string"
                ? result.error
                : fallbackMessage
        );
    }

    if (!result || typeof result !== "object" || Array.isArray(result)) {
        throw new Error(fallbackMessage);
    }

    return result;
}

function collectRequestData() {
    const recipientId = document.getElementById("recipientId").value;
    const collaborationType = document.getElementById("collaborationType").value;
    const genres = document.getElementById("genres").value
        .split(",")
        .map(genre => genre.trim())
        .filter(genre => genre !== "");

    const instrument = document.getElementById("instrument").value.trim();
    const skillLevel = document.getElementById("skillLevel").value;
    const city = document.getElementById("city").value.trim();
    const state = document.getElementById("state").value.trim();
    const message = document.getElementById("message").value.trim();

    if (!recipientId) {
        throw new Error("Recipient is required.");
    }

    if (!collaborationType) {
        throw new Error("Please select a collaboration type.");
    }

    if (genres.length === 0) {
        throw new Error("At least one genre is required.");
    }

    if (!instrument) {
        throw new Error("Please enter an instrument.");
    }

    if (!skillLevel) {
        throw new Error("Please select a skill level.");
    }

    if (!city) {
        throw new Error("Please enter a city.");
    }

    if (!state) {
        throw new Error("Please enter a state.");
    }

    const availabilitySlots = availabilityContainer.querySelectorAll(".availability-slot");

    const availability = [];

    for (const slot of availabilitySlots) {
        const day = slot.querySelector('[name="day"]').value;
        const startTime = slot.querySelector('[name="startTime"]').value;
        const endTime = slot.querySelector('[name="endTime"]').value;

        if (!day) {
            throw new Error("Please select a day.");
        }

        if (!startTime) {
            throw new Error("Please select a start time.");
        }

        if (!endTime) {
            throw new Error("Please select an end time.");
        }

        if (endTime <= startTime) {
            throw new Error("Start time must be before the end time.");
        }

        availability.push({
            day: day,
            startTime: startTime,
            endTime: endTime
        });
    }

    if (availability.length === 0) {
        throw new Error("At least one availability time is required.");
    }

    return {
        recipientId,
        bandId: document.getElementById("bandId").value || null,
        collaborationType,
        genres,
        roleNeeded: {
            instrument,
            skillLevel
        },
        location: {
            city,
            state
        },
        availability,
        message
    };
}

if (createRequestForm) {
    createRequestForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        requestError.textContent = "";

        const submitButton = createRequestForm.querySelector('button[type="submit"]');
        submitButton.disabled = true;

        try {
            const requestData = collectRequestData();

            const response = await fetch("/collaboration-requests", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                body: JSON.stringify(requestData)
            });

            const result = await readRequestResponse(
                response,
                "Unable to send collaboration request."
            );

            if (typeof result._id !== "string" || !result._id) {
                throw new Error("Unable to send collaboration request.");
            }

            window.location.href = `/collaboration-requests/${result._id}`;

        } catch (e) {
            requestError.textContent = e.message;
        } finally {
            submitButton.disabled = false;
        }
    });
}

async function updateRequestStatus(status, question = "") {
    requestError.textContent = "";

    const requestId = requestActions.dataset.requestId;

    acceptRequestButton.disabled = true;
    declineRequestButton.disabled = true;
    requestInfoButton.disabled = true;

    try {
        const response = await fetch(`/collaboration-requests/${requestId}/status`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json"
            },
            body: JSON.stringify({
                status: status,
                informationRequest: question
            })
        });

        await readRequestResponse(
            response,
            "Unable to update request status."
        );

        window.location.reload();

    } catch (e) {
        requestError.textContent = e.message;

        acceptRequestButton.disabled = false;
        declineRequestButton.disabled = false;
        requestInfoButton.disabled = false;
    }
}

if (acceptRequestButton) {
    acceptRequestButton.addEventListener("click", () => {
        updateRequestStatus("accepted");
    });
}

if (declineRequestButton) {
    declineRequestButton.addEventListener("click", () => {
        updateRequestStatus("declined");
    });
}

if (requestInfoButton) {
    requestInfoButton.addEventListener("click", () => {
        const question = informationRequest.value.trim();

        if (!question) {
            requestError.textContent = "Please specify what additional information you need.";
            return;
        }

        if (question.length > 1000) {
            requestError.textContent = "Information request cannot exceed 1000 characters.";
            return;
        }

        updateRequestStatus("needs_info", question);
    });
}

if (additionalInformationForm) {
    additionalInformationForm.addEventListener("submit", async(event) => {
        event.preventDefault();

        requestError.textContent = "";

        const additionalInformation = document.getElementById("additionalInformation").value.trim();

        if (!additionalInformation) {
            requestError.textContent = "Please provide additional information.";
            return;
        }

        if (additionalInformation.length > 1000) {
            requestError.textContent = "Additional information cannot exceed 1000 characters.";
            return;
        }

        const requestId = additionalInformationForm.dataset.requestId;

        const submitButton = additionalInformationForm.querySelector('button[type="submit"]');
        submitButton.disabled = true;

        try {
            const response = await fetch(`/collaboration-requests/${requestId}/additional-information`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                body: JSON.stringify({
                    additionalInformation: additionalInformation
                })
            });

            await readRequestResponse(
                response,
                "Unable to submit additional information."
            );

            window.location.reload();
        } catch (e) {
            requestError.textContent = e.message;
            submitButton.disabled = false;
        }
    });
}
