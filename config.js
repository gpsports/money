// The private GitHub repository that holds the signed-in data. The name is not a secret: opening it needs the owner's access key,
// which is typed into the app on each device and never stored here. Empty = the app works on this device only.
const CLOUD = { owner: 'gpsports', repo: 'money-data', path: 'data.json' };
