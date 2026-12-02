
# Infinite Scroll — Firebase Setup Guide

## 1. Overview

Infinite Scroll is a discussion board activity for Kukui Studio
that allows learners to create posts, reply to existing posts,
like posts, and participate in shared discussions in real time.

The activity uses cursor-based pagination and automatically
retrieves additional posts as learners scroll through the feed.

The activity uses Firebase Authentication and Cloud Firestore to
authenticate users, store posts, replies, and likes, and synchronize
content across multiple activity instances in real time.

This guide explains how to create and configure a Firebase project
for use with the Infinite Scroll activity.

The current implementation is a prototype and requires manual
configuration within the source code.

## 2. Prerequisites

- A Google account
- Access to the Firebase Console

The current text-based prototype can operate using Firebase's
Spark (free) plan, subject to its usage limits.

## 3. Creating a Firebase Project

1. Navigate to https://console.firebase.google.com/.
2. Select the option to create a new Firebase project.
3. Enter a project name, such as `kukui-infinite-scroll`.
4. Google Analytics is not required for this activity.
5. Complete the project creation process.
6. From the project overview, register a new web application
   using the web app icon (</>).
7. Enter an application nickname, such as `kukui-infinite-scroll-web`.
8. Firebase Hosting is not required.
9. Register the application and save the generated Firebase
   configuration object.

Firebase automatically creates an associated Google Cloud project.

For institutional use, the Firebase project should be created
under an institutionally managed Google Cloud organization,
subject to its permissions and policies.

## 4. Configuring Firebase Authentication

Infinite Scroll currently uses anonymous authentication to assign
each learner a Firebase user ID (UID).

To enable anonymous authentication:

1. Open the Firebase Console.
2. Navigate to Authentication.
3. Select Get Started if authentication has not been configured.
4. Open the Sign-in method tab.
5. Select Anonymous.
6. Enable the provider and save the changes.

Anonymous authentication allows learners to interact with the
activity without creating a separate Firebase account.

The authentication session is normally persisted within the
browser. Multiple tabs within the same browser profile and
origin may therefore share the same anonymous user identity.

This identity is not linked to the learner's Lamaku account.

## 5. Setting Up Cloud Firestore

1. Navigate to Firestore Database in the Firebase Console.
2. Select Create database.
3. Select the Standard edition.
4. Use the default database ID, `(default)`.
5. Select an appropriate database region.
6. Start the database in Production mode.
7. Complete the database creation process.

Collections and documents do not need to be created manually.
The activity creates post documents automatically when learners
submit posts.

## 6. Connecting Firebase to Infinite Scroll

### Firebase SDK

The Firebase JavaScript SDK is used by the activity to communicate
with Firebase Authentication and Cloud Firestore.

If Firebase is not already installed as a dependency, run the
following command from the repository root:

```bash
pnpm --filter @kukui/activities add firebase
```

### Firebase Configuration

Locate the following file:

```text
packages/activities/infinite-scroll/firebase.ts
```

Replace the existing Firebase configuration object with the
configuration generated for your registered Firebase web app.

```ts
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_STORAGE_BUCKET",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID",
};
```

The configuration can also be retrieved from the Firebase Console:

Project Settings > General > Your apps > SDK setup and configuration

### Configuration Fields

| Field | Description |
| --- | --- |
| apiKey | Identifies the Firebase project when making API requests. |
| authDomain | Domain used by Firebase Authentication. |
| projectId | Unique identifier of the Firebase project. |
| storageBucket | Default Cloud Storage bucket identifier, if configured. |
| messagingSenderId | Identifier associated with Firebase Cloud Messaging. |
| appId | Unique identifier of the registered Firebase application. |

Copy the values directly from the Firebase Console rather than
constructing them manually.

Cloud Storage and Firebase Cloud Messaging are not currently
required by the text-based prototype.

### API Key and Security Considerations

Firebase web configuration values are intended to be included
in client-side applications and may be visible to users. Users
are only able to do as your Firestore Security Rules allow them to.

The Firebase API key is not a substitute for authentication
or authorization. Database access must be controlled through
Firebase Authentication and Firestore Security Rules.

Never include private service account credentials, administrative
SDK credentials, or private keys in the activity configuration.

## 7. Firestore Security Rules

Firestore security rules determine which operations authenticated
users are permitted to perform.

Navigate to Firestore Database > Rules in the Firebase Console.

For a dedicated Infinite Scroll prototype project, use the
following rules:

```js
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    match /prototype/counter {
      allow read: if request.auth != null;

      allow update: if request.auth != null
        && request.resource.data.keys().hasOnly(['count'])
        && request.resource.data.count is int
        && request.resource.data.count == resource.data.count + 1;
    }

    match /posts/{postId} {
      allow read: if request.auth != null;
      allow create: if request.auth != null
        && request.resource.data.keys().hasOnly([
          'text', 'authorId', 'createdAt'
        ])
        && request.resource.data.text is string
        && request.resource.data.text.size() > 0
        && request.resource.data.text.size() <= 2000
        && request.resource.data.authorId == request.auth.uid
        && request.resource.data.createdAt == request.time;
      allow update: if request.auth != null
        && resource.data.authorId == request.auth.uid
        && resource.data.get('deleted', false) == false
        && request.resource.data.diff(resource.data)
        .affectedKeys().hasOnly([
          'text', 'deleted', 'deletedAt'
        ])
        && request.resource.data.text == ''
        && request.resource.data.deleted == true
        && request.resource.data.deletedAt == request.time;

      allow delete: if false;
      
      match /replies/{replyId} {
        allow read: if request.auth != null;

        allow create: if request.auth != null
          && exists(/databases/$(database)/documents/posts/$(postId))
          && get(/databases/$(database)/documents/posts/$(postId))
          .data.get('deleted', false) == false
          && request.resource.data.keys().hasOnly([
            'text', 'authorId', 'createdAt'
          ])
          && request.resource.data.text is string
          && request.resource.data.text.size() > 0
          && request.resource.data.text.size() <= 2000
          && request.resource.data.authorId == request.auth.uid
          && request.resource.data.createdAt == request.time;
          
        allow update: if false;

        allow delete: if request.auth != null
          && resource.data.authorId == request.auth.uid;
      }
      
      match /likes/{userId} {
        allow read: if request.auth != null;

        allow create: if request.auth != null
          && request.auth.uid == userId
          && exists(/databases/$(database)/documents/posts/$(postId))
          && get(/databases/$(database)/documents/posts/$(postId)).data
          .get('deleted', false) == false
          && request.resource.data.keys().hasOnly(['createdAt'])
          && request.resource.data.createdAt == request.time;
          
        allow update: if false;
        
        allow delete: if request.auth != null
          && request.auth.uid == userId;
      }
    }
  }
}
```

Make sure to publish the rules after making the changes.

### Post Permissions

These rules allow authenticated users to:

- Read posts.
- Create posts containing valid text.
- Create posts using their own Firebase UID.
- Create posts using a server-generated timestamp.
- Soft-delete their own posts.

The rules prevent users from:

- Creating posts without authentication.
- Creating posts under another user's UID.
- Creating posts exceeding the 2,000-character limit.
- Editing existing posts.
- Deleting posts belonging to another user.
- Permanently deleting post documents.
- Restoring deleted posts.

### Reply Permissions

Replies are stored in a subcollection belonging to an existing post.

Authenticated users can read replies and create replies on active
posts. The security rules verify that the parent post exists and
has not been deleted before allowing a reply to be created.

Replies follow the same validation requirements as posts, including
a 2,000-character limit, authenticated author ID, and server-generated
creation timestamp.

Learners can permanently delete their own replies but cannot
delete replies belonging to another user.

Editing existing replies is not supported.

### Like Permissions

Likes are stored in a subcollection belonging to an existing post.

Authenticated users can read likes, create their own likes,
and remove their own likes.

The document ID of each like must match the authenticated
user's Firebase UID. This prevents users from creating likes
on behalf of another UID or maintaining multiple like documents
under the same UID for a single post.

The security rules also verify that:

- The parent post exists.
- The parent post has not been deleted when creating a like.
- Like documents contain only the required createdAt field.
- The creation timestamp matches the server timestamp.
- Users cannot update existing like documents.
- Users cannot remove likes belonging to another user.

### Security Considerations

These rules are intended for prototype testing only.
Any anonymously authenticated user of the Firebase project
can access the shared feed.

Anonymous authentication does not verify learner identity,
institutional affiliation, or course enrollment.

For an existing Firebase project, integrate these rules with
its existing security rules rather than replacing unrelated rules.

## 8. Database Structure and Naming Conventions

### Collection Structure

The activity currently uses a top-level Firestore collection
named `posts`.

Each post may contain two subcollections named `replies`
and `likes`.

```text
(default)
└── posts
    └── {postId}
        ├── text
        ├── authorId
        ├── createdAt
        ├── deleted (optional)
        ├── deletedAt (optional)
        ├── replies
        │   └── {replyId}
        │       ├── text
        │       ├── authorId
        │       └── createdAt
        └── likes
            └── {userId}
                └── createdAt
```

### Post Document Fields

| Field | Data Type | Description |
| --- | --- | --- |
| text | string | Text content of the post. |
| authorId | string | Firebase UID of the post author. |
| createdAt | timestamp | Server-generated creation timestamp. |
| deleted | boolean (optional) | Indicates whether the post has been soft-deleted. |
| deletedAt | timestamp (optional) | Server-generated deletion timestamp. |

### Example Post Document

```text
Collection: posts
Document ID: Automatically generated

text: "What did everyone think about today's discussion?"
authorId: "exampleFirebaseUserId"
createdAt: Firestore Timestamp
```

### Reply Documents

Each post may contain a subcollection named `replies`.

Reply documents contain the following fields:

| Field | Data Type | Description |
| --- | --- | --- |
| text | string | Text content of the reply. |
| authorId | string | Firebase UID of the reply author. |
| createdAt | timestamp | Server-generated creation timestamp. |

Both post IDs and reply IDs are automatically generated by Firestore.

The document path follows this convention:

`posts/{postId}/replies/{replyId}`

A separate parent post ID field is not required because the
relationship is represented by the document path.

Reply subcollections are automatically created when the first
reply is submitted.

### Reply Functionality

Each active post provides two reply controls:

- **Reply:** Opens the reply composer without displaying
  existing replies.
- **Show Replies:** Expands the conversation and displays
  existing replies alongside the reply composer.

After successfully submitting a reply through either method,
the full conversation is displayed so that the learner can
immediately view their newly submitted reply.

Existing replies are retrieved in ascending order by
`createdAt`, with the oldest replies displayed first.

A real-time Firestore listener is established when a learner
expands the conversation. The listener is removed when the
conversation is collapsed or the component is unmounted.

Opening the standalone reply composer does not retrieve
existing replies, reducing unnecessary database reads
and active listeners.

Deleted posts retain the Show Replies button but do not
allow new replies to be submitted.

The activity currently supports one level of replies.
Nested replies are not supported.

### Like Documents

Each post may contain a subcollection named `likes`.

Like documents contain the following field:

| Field | Data Type | Description |
| --- | --- | --- |
| createdAt | timestamp | Server-generated creation timestamp. |

Unlike posts and replies, like documents use the authenticated
Firebase user's UID as their document ID.

The document path follows this convention:

`posts/{postId}/likes/{userId}`

This ensures that each authenticated UID can maintain only
one like per post.

Liking a post creates a document in its likes subcollection.
Unliking a post deletes the corresponding document.

The total number of documents in the subcollection represents
the post's like count. A separate counter field is not required.

Like subcollections are automatically created when the first
like is submitted.

### Like Functionality

Learners can like or unlike active posts using the Like button.

The activity displays the total number of likes and indicates
whether the current user has liked the post.

Each loaded active post uses a real-time Firestore listener
to synchronize its like count and the current user's liked
state.

The liked state is determined by checking whether the likes
subcollection contains a document matching the authenticated
user's UID.

A loading lock prevents overlapping like and unlike requests
caused by rapid button clicks.

The liked state is represented by bold text and a filled
thumbs-up icon. The unliked state uses regular text and an
outlined thumbs-up icon.

Deleted posts do not display the Like button.

Likes are currently supported on posts but not on replies.

### Activity Icons

The Like and Reply icons are implemented using custom inline
SVGs in `Icons.tsx`.

The Like icon uses a thumbs-up design with outlined and filled
variants. The Reply icon uses an outlined speech bubble design.

The icons use `currentColor` to adapt to the activity's light
and dark themes.

No external icon library or third-party icon assets are
required.

### Post Retrieval and Pagination

Posts are retrieved in descending order by `createdAt`, with
the newest posts displayed first.

Documents without a `createdAt` field will not be returned by
the current ordered query.

The activity initially retrieves up to 10 posts. Additional
posts are retrieved in batches of 10 using Firestore's
cursor-based pagination.

The following Firestore functions are used:

- `limit()` restricts the number of documents retrieved.
- `startAfter()` retrieves documents after the pagination cursor.
- `endAt()` establishes the boundary of the real-time listener.
- `onSnapshot()` keeps loaded posts synchronized in real time.

The real-time listener expands as additional pages are loaded.
This allows new posts and post deletions to appear without
removing previously loaded posts.

The browser's IntersectionObserver API detects when the
learner approaches the bottom of the feed and automatically
triggers the retrieval of additional posts.

A Load More button is also provided as a manual and
accessible alternative.

A loading lock prevents overlapping pagination requests.
The lock remains active until the expanded real-time listener
receives a confirmed server snapshot.

Automatic retrieval stops when the end of the feed is reached.

### Post and Reply Deletion

Learners can delete their own posts and replies.

Posts use soft deletion to preserve existing conversations.
When a post is deleted, its text is cleared, its `deleted`
field is set to true, and a server-generated `deletedAt`
timestamp is recorded.

Existing replies remain accessible, but new replies cannot
be submitted to deleted posts.

Existing like documents are retained when a post is
soft-deleted, but the Like button is no longer displayed
and new likes cannot be created.

Replies use hard deletion because they do not contain
nested reply subcollections.

Ownership is enforced through Firestore security rules
using the authenticated user's UID.

Editing and restoring deleted posts are not supported.

### Naming Conventions

- Collection names use lowercase plural nouns
  (e.g., `posts`, `replies`, and `likes`).
- Post and reply document IDs are automatically generated
  by Firestore.
- Like document IDs use the authenticated user's Firebase UID.
- Document field names use camelCase (e.g., `authorId`).
- User identifiers are obtained from Firebase Authentication.
- Creation and deletion timestamps are generated using
  `serverTimestamp()`.

Collection and field names are case-sensitive and must match
the names used in the activity's source code and security rules.

Collections and subcollections are automatically created when
their first documents are submitted.

## 9. Content Security Policy and SCORM Integration

Kukui Studio activities can be exported as SCORM packages
and embedded within learning management systems such as Lamakū.

Firebase requires external network requests that may be blocked
by the activity's Content Security Policy (CSP).

The Infinite Scroll activity requires access to the following
Firebase endpoints:

- https://identitytoolkit.googleapis.com
- https://securetoken.googleapis.com
- https://firestore.googleapis.com

The activity-specific CSP is defined in:

```text
apps/engine-web/infinite-scroll.html
```

Ensure that the `connect-src` directive includes the Firebase
endpoints in addition to the existing permitted sources.

```html
connect-src 'self'
  https://www.youtube.com
  https://www.youtube-nocookie.com
  https://identitytoolkit.googleapis.com
  https://securetoken.googleapis.com
  https://firestore.googleapis.com;
```

The remaining Content Security Policy directives should be
preserved.

Changes should be made to the source HTML file rather than
the generated HTML file in the build directory.

### Building the SCORM Package

From the repository root, run:

```bash
pnpm --filter @kukui/engine-web run build
node packaging/pack-scorm.js --activity infinite-scroll
```

The generated SCORM package can be found at:

```text
packaging/build/kukui-infinite-scroll.scorm.zip
```

Upload the package to Lamaku to test Firebase connectivity
within the learning management system.

Institutional security policies may impose additional
restrictions on external network connections.

## 10. Testing the Activity

### Local Testing

Start Kukui Studio from the repository root:

```bash
pnpm dev:studio
```

Open the Infinite Scroll activity and verify that:

- [ ] The activity successfully connects to Firebase.
- [ ] A learner can submit a text post.
- [ ] Empty posts cannot be submitted.
- [ ] New posts appear in the feed.
- [ ] Posts appear in reverse chronological order.
- [ ] Posts persist after refreshing the activity.
- [ ] Posts appear in real time across multiple activity instances.
- [ ] Post documents appear in the Firebase Console.
- [ ] Posts from the current user are labeled "You".
- [ ] Posts from other users are labeled "Anonymous learner".

To test multiple user identities, use separate browser profiles,
different browsers, or a regular and an incognito window.

Multiple tabs in the same browser profile may share the same
Firebase authentication session.

### Reply Testing

- [ ] Each post has an expandable reply section.
- [ ] Reply sections expand and collapse independently.
- [ ] Empty replies cannot be submitted.
- [ ] Replies appear beneath the correct parent post.
- [ ] Replies appear in chronological order.
- [ ] Replies persist after refreshing the activity.
- [ ] Replies synchronize across separate browser sessions.
- [ ] Author labels correctly distinguish users.
- [ ] Reply documents appear in the correct Firestore subcollection.

### Reply Interface Testing

- [ ] Reply and Show Replies appear on active posts.
- [ ] Clicking Reply displays only the reply composer.
- [ ] Clicking Cancel Reply closes the standalone composer.
- [ ] Clicking Show Replies displays existing replies and
      the reply composer.
- [ ] Switching between reply controls works correctly.
- [ ] Successfully submitting through Reply automatically
      expands the conversation.
- [ ] Submitting through Show Replies keeps the conversation
      expanded.
- [ ] Newly submitted replies appear in real time.
- [ ] Failed submissions preserve the composer and display
      an error message.
- [ ] Deleted posts only provide the Show Replies option.

### Deletion Testing

- [ ] Learners can delete their own posts.
- [ ] Learners cannot delete posts belonging to another user.
- [ ] Deleted posts display a deletion placeholder.
- [ ] Existing replies remain accessible on deleted posts.
- [ ] New replies cannot be submitted to deleted posts.
- [ ] Learners can delete their own replies.
- [ ] Learners cannot delete replies belonging to another user.
- [ ] Post documents remain in Firestore after soft deletion.
- [ ] Deleted reply documents are removed from Firestore.
- [ ] Deletion synchronizes across separate browser sessions.

### Infinite Scrolling Testing

- [ ] The initial query retrieves up to 10 posts.
- [ ] Posts are displayed from newest to oldest.
- [ ] Scrolling near the bottom automatically loads more posts.
- [ ] The manual Load More button functions correctly.
- [ ] Previously loaded posts remain visible.
- [ ] Duplicate posts do not appear.
- [ ] Rapid scrolling does not trigger overlapping pagination requests.
- [ ] New posts continue appearing in real time.
- [ ] Deletion and replies function on older loaded posts.
- [ ] Retrieval stops when the end of the feed is reached.
- [ ] Refreshing the activity resets pagination.

### Likes Testing

- [ ] Posts without likes display Like (0).
- [ ] Liking creates a document using the authenticated user's UID.
- [ ] The liked state displays a filled icon and bold text.
- [ ] Unliking removes the corresponding document.
- [ ] Refreshing preserves the user's liked state.
- [ ] Separate browser sessions can like posts independently.
- [ ] Like counts synchronize in real time across sessions.
- [ ] Rapid clicking does not create duplicate likes.
- [ ] Likes function on posts loaded through pagination.
- [ ] Deleted posts do not display the Like button.
- [ ] Reply functionality remains unaffected.
- [ ] Like and Reply icons display correctly in light and dark themes.

### Firestore Security Testing

Use the Firebase Rules Playground or Firebase Emulator
to verify that security restrictions are enforced independently
of the activity's user interface.

- [ ] Unauthenticated users cannot read or write discussion data.
- [ ] Users cannot create posts or replies under another user's UID.
- [ ] Posts and replies exceeding the character limit are rejected.
- [ ] Invalid or unexpected document fields are rejected.
- [ ] Users cannot delete posts or replies belonging to another user.
- [ ] Deleted posts cannot be restored by learners.
- [ ] New replies cannot be created on deleted or nonexistent posts.
- [ ] Users can create likes under their own UID.
- [ ] Users cannot create likes under another user's UID.
- [ ] Users can remove their own likes.
- [ ] Users cannot remove another user's likes.
- [ ] Existing like documents cannot be updated.
- [ ] New likes cannot be created on deleted or nonexistent posts.

The Firebase Emulator may be required to accurately test
operations involving server-generated timestamps.

### Lamakū Testing

After exporting and uploading the SCORM package, verify that:

- [ ] Firebase authentication succeeds.
- [ ] The activity can retrieve existing posts.
- [ ] New posts can be submitted.
- [ ] Posts synchronize between activity instances.
- [ ] Posts persist after closing and reopening the activity.
- [ ] Reply and Show Replies controls function correctly.
- [ ] Replies synchronize between activity instances.
- [ ] Post and reply deletion function correctly.
- [ ] Automatic infinite scrolling functions within the SCORM iframe.
- [ ] The manual Load More button functions correctly.
- [ ] Learners can like and unlike posts.
- [ ] Like counts synchronize between activity instances.
- [ ] Icons display correctly.
- [ ] No Firebase-related Content Security Policy errors occur.

### Troubleshooting

| Issue | Possible Cause |
| --- | --- |
| auth/network-request-failed | Network connectivity or CSP restrictions. |
| auth/operation-not-allowed | Anonymous authentication is not enabled. |
| Missing or insufficient permissions | Firestore security rules or authentication issues. |
| Posts are stored but not displayed | Incorrect collection name, field name, or missing createdAt field. |
| Multiple tabs display the same user | Shared browser authentication session. |
| Replies cannot be submitted | The parent post has been deleted or the reply violates security rules. |
| Likes cannot be submitted | Missing likes security rules, authentication issues, or a deleted parent post. |
| Automatic scrolling does not retrieve more posts | IntersectionObserver behavior or viewport restrictions within the embedded activity. |
| Like counts do not synchronize | Firestore listener, network connectivity, or security rule issues. |

## 11. Current Limitations

Infinite Scroll is currently a proof-of-concept activity.

### Configuration and Authentication

- Firebase configuration is hardcoded in the source code.
- All activity instances connected to the same project and
  collection share a single discussion feed.
- Anonymous authentication does not verify learner enrollment
  or institutional identity.
- Secure class-specific data isolation is not implemented.
- Content ownership is tied to the anonymous Firebase
  authentication UID rather than a verified LMS identity.
- Clearing browser authentication data may result in the
  learner receiving a new anonymous UID.

### Activity Functionality

- Replies are limited to a single level of conversation.
- Reply counts are not displayed.
- Likes are supported on posts but not on replies.
- Additional reaction types are not supported.
- Editing posts and replies is not supported.
- Restoring deleted posts is not supported.
- Deleted post documents remain in Firestore to preserve
  their associated conversations.
- Like documents are retained when their parent post is
  soft-deleted.
- Image and video attachments are not supported.

### Performance and Scalability

- The post pagination size is currently hardcoded to 10.
- Reply retrieval does not currently support pagination.
- Expanding the real-time post listener may result in
  previously loaded documents being read again, increasing
  Firestore read usage.
- Each loaded active post maintains a separate real-time
  listener for its likes subcollection.
- Like counts are calculated from retrieved like documents
  rather than a dedicated aggregate counter.
- The number of active listeners and document reads may
  increase significantly as the activity scales.
- Firebase usage is subject to project quotas and billing limits.

### Security and Deployment

- Rate limiting and content moderation are not implemented.
- Like ownership is based on anonymous Firebase UIDs rather
  than verified learner identities.
- Authenticated users can read the anonymous UIDs stored
  in the likes subcollections.
- Automatic infinite scrolling and the latest discussion
  board features within the Lamakū SCORM environment
  require further testing.

The prototype should only be used with non-sensitive test data.

Production deployment would require appropriate authentication,
authorization, data governance, moderation, billing management,
performance optimization, and institutional approval.

## References

- Firebase Web Setup:
  https://firebase.google.com/docs/web/setup
- Anonymous Authentication:
  https://firebase.google.com/docs/auth/web/anonymous-auth
- Cloud Firestore:
  https://firebase.google.com/docs/firestore
- Firestore Security Rules:
  https://firebase.google.com/docs/firestore/security/get-started
- Firebase API Keys:
  https://firebase.google.com/docs/projects/api-keys
