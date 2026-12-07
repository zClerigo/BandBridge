// This file is implemented by Pratiksha Dadhania
const createPostForm = document.getElementById('createPostForm');
const editPostForm = document.getElementById('editPostForm');
const deleteButton = document.getElementById('deleteButton');
const likeButton = document.getElementById('likeButton');
const unlikeButton = document.getElementById('unlikeButton');
const addCommentForm = document.getElementById('addCommentForm');

if (createPostForm) {
    createPostForm.addEventListener('submit', (event) => {

        const content = createPostForm.elements.content.value.trim();
        const mediaUrl = createPostForm.elements.mediaUrl.value.trim();

        if (!content) {
            event.preventDefault();
            alert("Post content cannot be empty.");
            return;
        }

        if (mediaUrl) {
            const parsedUrl = URL.parse(mediaUrl);

            if (!parsedUrl) {
                event.preventDefault();
                alert("Please enter a valid media URL.");
                return;
            }

            if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
                event.preventDefault();
                alert("The media URL must be HTTP or HTTPS.");
                return;
            }
        }
    });
}

if (editPostForm) {
    editPostForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        const postId = editPostForm.dataset.postId;
        const content = editPostForm.elements.content.value.trim();
        const mediaUrl = editPostForm.elements.mediaUrl.value.trim();

        if (!content) {
            alert("Post content cannot be empty.");
            return;
        }

        if (mediaUrl) {
            const parsedUrl = URL.parse(mediaUrl);

            if (!parsedUrl) {
                alert("Please enter a valid media URL.");
                return;
            }

            if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
                alert("The media URL must be HTTP or HTTPS.");
                return;
            }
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
                alert(await response.text());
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
                alert(await response.text());
                return;
            }

            window.location.href = '/';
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
                alert(await response.text());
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
                alert(await response.text());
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

        if (!content) {
            alert("Comment cannot be empty.");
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
                alert(await response.text());
                return;
            }

            window.location.reload();
        } catch (e) {
            alert(e.message);
        }

    });
}