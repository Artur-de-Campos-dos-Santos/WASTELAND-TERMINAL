// Flip the PE subsystem from console (3) to Windows GUI (2) so no terminal opens.
const fs = require("fs");
const file = process.argv[2];
if (!file) throw new Error("usage: node patch-exe-gui.js <exe>");

const buf = fs.readFileSync(file);
const peOffset = buf.readUInt32LE(0x3c);
if (buf.toString("ascii", peOffset, peOffset + 4) !== "PE\0\0") {
  throw new Error("not a PE file");
}
const subsystemOffset = peOffset + 24 + 68;
if (buf.readUInt16LE(subsystemOffset) !== 3) {
  throw new Error("unexpected subsystem: " + buf.readUInt16LE(subsystemOffset));
}
buf.writeUInt16LE(2, subsystemOffset);
fs.writeFileSync(file, buf);
console.log("Patched to Windows GUI subsystem:", file);
