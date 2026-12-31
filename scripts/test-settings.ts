import assert from "node:assert/strict";
import {
  SETTINGS_SECTIONS,
  filterSettingsSections,
  getAuthorizedSections,
  getAuthorizedStartPages,
  resolveTabFromParam,
} from "../src/lib/settingsConfig";

// 1. All 10 sections are registered
assert.equal(SETTINGS_SECTIONS.length, 10, "Should define all 10 settings sections");

// 2. Super Admin vs non-Super Admin permission boundaries
const superAdminSections = getAuthorizedSections("SUPER_ADMIN");
const adminSections = getAuthorizedSections("ADMIN");
const writerSections = getAuthorizedSections("WRITER");

assert.equal(superAdminSections.length, 10);
assert.equal(adminSections.length, 7);
assert.equal(writerSections.length, 7);
assert.ok(superAdminSections.some((s) => s.id === "backup"));
assert.ok(!adminSections.some((s) => s.id === "backup"));
assert.ok(!writerSections.some((s) => s.id === "import-sheet"));

// 3. Deep link resolution enforces role restrictions
assert.equal(resolveTabFromParam("backup", "SUPER_ADMIN"), "backup");
assert.equal(resolveTabFromParam("backup", "WRITER"), "profile");
assert.equal(resolveTabFromParam("commission-password", "ADMIN"), "profile");
assert.equal(resolveTabFromParam("user-manual", "WRITER"), "manual");
assert.equal(resolveTabFromParam("chat-appearance", "LINKER"), "chat-appearance");

// 4. Keyword search ("wallpaper", "email", "chime", "session", "restore", "Excel")
assert.equal(filterSettingsSections(superAdminSections, "wallpaper")[0]?.id, "chat-appearance");
assert.equal(filterSettingsSections(superAdminSections, "email")[0]?.id, "profile");
assert.equal(filterSettingsSections(superAdminSections, "chime")[0]?.id, "notifications");
assert.equal(filterSettingsSections(superAdminSections, "session")[0]?.id, "security");
assert.equal(filterSettingsSections(superAdminSections, "restore")[0]?.id, "backup");
assert.equal(filterSettingsSections(superAdminSections, "Excel")[0]?.id, "import-sheet");
assert.equal(filterSettingsSections(writerSections, "Excel").length, 0, "Writers cannot see Excel import");

// 5. Start-page permission filtering
const writerStartPages = getAuthorizedStartPages("WRITER");
assert.ok(writerStartPages.some((p) => p.id === "/articles"));
assert.ok(!writerStartPages.some((p) => p.id === "/links"));

const linkerStartPages = getAuthorizedStartPages("LINKER");
assert.ok(linkerStartPages.some((p) => p.id === "/links"));
assert.ok(!linkerStartPages.some((p) => p.id === "/articles"));

console.log("All Settings configuration & permission tests passed!");
