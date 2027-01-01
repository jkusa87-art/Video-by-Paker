// Interfejs muzyki ma jedno źródło (../interfejs/muzyka), wspólne z Androidem; tu trafia do paczki programu.
const fs = require('fs'), path = require('path');
const dst = path.join(__dirname, 'muzyka', 'app');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(path.join(__dirname, '..', 'interfejs', 'muzyka'), dst, { recursive: true });
