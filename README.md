# Thartheel

A modern Quran recitation and memorization tracking platform designed to help users maintain consistency, track progress, and build sustainable reading habits.

## Live Demo

https://thartheel-sand.vercel.app

## Features

### Quran Recitation Tracking
<img width="1366" height="720" alt="recitation-view" src="https://github.com/user-attachments/assets/39d8e45b-81ce-48bc-b18b-571d0d8a14d2" />

* Track reading progress page-by-page
* Resume from the last reading position
* Daily reading history
* Khatm progress tracking

### Memorization (Hifdh) Tracking
<img width="1366" height="720" alt="hifdh-view" src="https://github.com/user-attachments/assets/0c1a4d05-561d-4e30-b7d7-0b28a042b388" />

* Mark memorized ayahs
* Track memorization progress
* Review completed memorization

### Streak System

* Daily recitation streaks
* Longest streak tracking
* Reading consistency analytics

### Cloud Synchronization

* Google Sign-In
* Firestore persistence
* Multi-device support
* User-specific data isolation

### User Accounts
<img width="1366" height="720" alt="google-login" src="https://github.com/user-attachments/assets/5e7047fd-17e6-4b56-966b-8c0e0502f21b" />

* Secure Google Authentication
* Independent progress per user
* Private reading history and statistics

## Tech Stack

### Frontend

* React
* TypeScript
* Vite
* Material UI
* Zustand

### Backend Services

* Firebase Authentication
* Firebase Firestore

### Deployment

* Vercel

## Architecture

```text
User
  ↓
Google Authentication
  ↓
Firebase Auth
  ↓
Firestore

users/{uid}
 ├── profile
 ├── reading progress
 ├── streak data
 └── habit_logs
```

## Future Plans

* HADO Nexus integration
* Reading analytics dashboard
* Enhanced memorization tracking
* Mobile application

## Author

Abdul Haadi

Built as part of the HADO Nexus ecosystem.
