import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
const blueprint = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf-8'),
) as { firestore: Record<string, unknown> };

test('firestore.rules starts with rules_version 2 and default-deny catch-all', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2';/);
  assert.match(rulesContent, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  for (const collectionPath of Object.keys(blueprint.firestore)) {
    assert.ok(
      rulesContent.includes(`match ${collectionPath}`),
      `Missing match block for ${collectionPath}`,
    );
  }
});

test('Dirty Dozen security invariants are strictly enforced', () => {
  // 1 & 2: Regular users cannot self-assign super_admin or mutate role
  assert.match(rulesContent, /isOwner\(userId\) && incoming\(\)\.role == 'tenant_owner'/);
  assert.match(rulesContent, /incoming\(\)\.role == existing\(\)\.role/);

  // 3 & 12: Strict key allowlists block shadow fields & secret keys in gatewaySettings
  assert.ok(rulesContent.includes('data.keys().hasOnly('));
  assert.ok(!rulesContent.includes('stripeSecretKey'));

  // 4: Admin email check strictly requires email_verified == true
  assert.match(
    rulesContent,
    /function isAdmin\(\)\s*\{\s*return isVerifiedUser\(\) &&/,
  );
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);

  // 5: No blanket isSignedIn() reads on PII or list queries
  assert.doesNotMatch(rulesContent, /allow (read|get|list):\s*if isSignedIn\(\);/);

  // 6 & 7: Tenant owner can only create trial for self and cannot self-upgrade plan
  assert.match(rulesContent, /incoming\(\)\.ownerUid == request\.auth\.uid &&\s*incoming\(\)\.planId == 'trial'/);
  assert.match(rulesContent, /affectedKeys\(\)\.hasOnly\(\['companyName', 'nicheId', 'updatedAt'\]\)/);

  // 8: Strict server timestamps (request.time)
  assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesContent, /incoming\(\)\.updatedAt == request\.time/);

  // 9: Path ID poisoning guard
  assert.match(rulesContent, /id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);

  // 10 & 11: Billing, Partners, Commissions, Gateways, Cloud Snapshots & Automation Blueprints strictly gated on isAdmin()
  assert.match(rulesContent, /match \/partners\/\{partnerId\}[\s\S]*?allow get: if isAdmin\(\)/);
  assert.match(rulesContent, /match \/commissions\/\{commissionId\}[\s\S]*?allow get: if isAdmin\(\)/);
  assert.match(rulesContent, /match \/gatewaySettings\/\{gatewayId\}[\s\S]*?allow get: if isAdmin\(\)/);
  assert.match(rulesContent, /match \/adminControlSnapshots\/\{snapshotId\}[\s\S]*?isValidAdminControlSnapshot\(incoming\(\)\)/);
  assert.match(rulesContent, /match \/automationBlueprints\/\{blueprintId\}[\s\S]*?isValidAutomationBlueprint\(incoming\(\)\)/);
  assert.match(rulesContent, /data\.targetTenantIds\.size\(\) <= 100/);
  assert.match(rulesContent, /data\.scope != 'all_tenants' \|\| data\.targetTenantIds\.size\(\) == 0/);
  assert.match(rulesContent, /isValidId\(data\.targetTenantIds\[data\.targetTenantIds\.size\(\) - 1\]\)/);
  assert.match(rulesContent, /data\.configMap is map && data\.configMap\.size\(\) <= 40/);
  assert.doesNotMatch(rulesContent, /\|\|\s*isAdmin\(\)\s*\)\s*&&\s*incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['status', 'updatedAt'\]\)/);
});
