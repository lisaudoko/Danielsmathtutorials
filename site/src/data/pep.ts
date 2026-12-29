// Daniel Tutorial PEP has its own project (the pep branch) and is uploaded to /pep/ on Hostinger.
// Set online to true once it works there. Until then the home page shows it only in the local preview.
const online: boolean = false;

export const pep = { name: 'Daniel Tutorial PEP', show: online || import.meta.env.DEV };
