// This file is implemented by Pratiksha Dadhania
const createPostForm = document.getElementById('createPostForm');
const editPostForm = document.getElementById('editPostForm');
const deleteButton = document.getElementById('deleteButton');
const likeButton = document.getElementById('likeButton');
const unlikeButton = document.getElementById('unlikeButton');
const addCommentForm = document.getElementById('addCommentForm');

function validatePostFields(form, content, mediaUrl) {
    const contentLimit = form.elements.content.maxLength;
    if (!content || content.length > contentLimit) {
        return 'Post content must be between 1 and ' + contentLimit + ' characters.';
    }
    if (!mediaUrl) return '';
    const mediaLimit = form.elements.mediaUrl.maxLength;
    if (mediaUrl.length > mediaLimit) return 'Media URL must be at most ' + mediaLimit + ' characters.';

    try {
        const url = new URL(mediaUrl);
        return ['http:', 'https:'].includes(url.protocol) ? '' : 'The media URL must use HTTP or HTTPS.';
    } catch {
        return 'Enter a valid media URL.';
    }
}

async function readPostError(response) {
    if (response.headers.get('content-type')?.includes('application/json')) {
        const result = await response.json();
        return result.error || 'The posts request failed.';
    }
    return (await response.text()) || 'The posts request failed.';
}

if (createPostForm) {
    createPostForm.addEventListener('submit', (event) => {

        const content = createPostForm.elements.content.value.trim();
        const mediaUrl = createPostForm.elements.mediaUrl.value.trim();

        const validationError = validatePostFields(createPostForm, content, mediaUrl);
        if (validationError) {
            event.preventDefault();
            alert(validationError);
        }
    });
}

if (editPostForm) {
    editPostForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        const postId = editPostForm.dataset.postId;
        const content = editPostForm.elements.content.value.trim();
        const mediaUrl = editPostForm.elements.mediaUrl.value.trim();

        const validationError = validatePostFields(editPostForm, content, mediaUrl);
        if (validationError) {
            alert(validationError);
            return;
        }

        try {
            const updatedPost = {
                content: content,
                mediaUrl: mediaUrl
            };

            const response = await fetch(`/posts/${postId}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(updatedPost)
            });

            if (!response.ok) {
                alert(await readPostError(response));
                return;
            }
            window.location.href = `/posts/${postId}`;
        } catch (e) {
            alert(e.message);
        }
    });
}

if (deleteButton) {
    deleteButton.addEventListener('click', async () => {
        const postId = deleteButton.dataset.postId;

        if (!confirm("Are you sure you want to delete this post?")) {
            return;
        }

        try {
            const response = await fetch(`/posts/${postId}`, {
                method: 'DELETE'
            });

            if (!response.ok) {
                alert(await readPostError(response));
                return;
            }

            window.location.href = '/posts';
        } catch (e) {
            alert(e.message);
        }
    });
}

if (likeButton) {
    likeButton.addEventListener('click', async () => {
        const postId = likeButton.dataset.postId;

        try {
            const response = await fetch(`/posts/${postId}/like`, {
                method: 'POST'
            });

            if (!response.ok) {
                alert(await readPostError(response));
                return;
            }

            window.location.reload();
        } catch (e) {
            alert(e.message);
        }
    });
}

if (unlikeButton) {
    unlikeButton.addEventListener('click', async () => {
        const postId = unlikeButton.dataset.postId;

        try {
            const response = await fetch(`/posts/${postId}/unlike`, {
                method: 'POST'
            });

            if (!response.ok) {
                alert(await readPostError(response));
                return;
            }

            window.location.reload();
        } catch (e) {
            alert(e.message);
        }
    });
}

if (addCommentForm) {
    addCommentForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        const postId = addCommentForm.dataset.postId;
        const content = addCommentForm.elements.content.value.trim();

        const limit = addCommentForm.elements.content.maxLength;
        if (!content || content.length > limit) {
            alert('Comment content must be between 1 and ' + limit + ' characters.');
            return;
        }

        try {
            const response = await fetch(`/posts/${postId}/comments`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    content: content
                })
            });

            if (!response.ok) {
                alert(await readPostError(response));
                return;
            }

            window.location.reload();
        } catch (e) {
            alert(e.message);
        }

    });
}