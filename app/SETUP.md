# iPad app setup

One-time steps only a person can do. After them, every push to `main`
that touches the games builds the app and sends it to TestFlight on its
own, and a monthly build keeps it from expiring.

Status: all done on 2026-11-27. The app is installed on her iPad
through TestFlight. Her own Apple ID is an internal tester: it was
added in Users and Access with the Developer role, accepted, then
added to the `Family` group.

Apple warned on that upload: from April 2027 uploads must be built
with the iOS 27 SDK (Xcode 27). If builds start failing then, the
`macos-26` runner in the workflow needs to move to one with Xcode 27.

## 1. Join the Apple Developer Program

- [x] Go to https://developer.apple.com/programs/enroll and enroll as an
      **Individual**, with the Apple ID you want to own the app. That
      Apple ID needs two-factor authentication. It costs $99 a year.
      Approval is usually within 48 hours.

## 2. Register the app

Once enrolled:

- [x] **Team ID.** https://developer.apple.com/account, then Membership
      details. Copy the 10-character Team ID.
- [x] **Bundle ID.** Certificates, Identifiers & Profiles, then
      Identifiers, then **+**, then App IDs, then App. Description
      `Pony Games`, Explicit Bundle ID `io.github.eubanksd55.ponygames`.
      No capabilities. Register.
- [x] **App record.** https://appstoreconnect.apple.com, Apps, then
      **+**, then New App. Platform iOS, name `Pony Games`, language
      English (U.S.), the bundle ID above, SKU `ponygames`, Full Access.
      The name must be unused across the whole App Store, even for an
      app only you will see. If it is taken, add a word
      (`Pony Games Letters`); it is only a label.

## 3. Make the key the build signs with

- [x] App Store Connect, Users and Access, Integrations, App Store
      Connect API, **Team Keys**. (The first time, it asks you to
      request access; accept.) Generate a key named `GitHub TestFlight`
      with **Admin** access. Admin is needed: the build creates its own
      signing certificate with it.
- [x] Download the `.p8` file. Apple only lets you download it once.
      Note the **Key ID** beside it and the **Issuer ID** above the list.

## 4. Hand the key to the build

From the repo, in a terminal on the laptop (or in Claude Code with a
leading `! `):

```
bash app/set-secrets.sh TEAMID KEYID ISSUERID /path/to/AuthKey_KEYID.p8
```

Run it only after the app record in step 2 exists: the upload needs it.
It takes the Team ID, Key ID, Issuer ID and the `.p8` path (a file
in Windows Downloads is at `/mnt/c/Users/<you>/Downloads/`), and asks
for any left out. It stores
them as GitHub secrets, switches the build on and starts the first one.
The build takes about 15 minutes.

## 5. Put it on her iPad

- [x] App Store Connect, Apps, Pony Games, then the **TestFlight** tab
      at the top of the app's page (it only exists once the app record
      does). Once the build shows as
      ready, make an **Internal Testing** group called `Family`, turn on
      automatic distribution, and add yourself.
- [x] On her iPad, install **TestFlight** from the App Store. Open the
      invite email on the iPad and accept it, or sign in to TestFlight
      with the tester's Apple ID. Install Pony Games.
- [x] In the app, pick a Premium voice on any game's title screen.

Things to check on the iPad the first time:

- The voice picker lists the downloaded voices marked "(Premium)" or
  "(Enhanced)".
- Speech and the chimes play with the silent switch on and off.
- Her letter set and word list start fresh: the app keeps its own
  settings, separate from Safari's.
