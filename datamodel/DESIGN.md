# Multi-Tenant Document Storage System Design

## Overview

This is a comprehensive database design for a multi-tenant document storage system with the following capabilities:

- **Hierarchical Multi-Tenancy**: Organizations can have parent-child client relationships
- **Item Management**: Store various types of documents/resources with CRUD access control
- **Item Versioning & Blob Storage**: Complete version history with smart deduplication
- **Approval Workflows**: Multi-step approval chains with role-based permissions
- **Item Assets**: Non-hierarchical grouping of items for bundled releases
- **Role-Based Access Control**: Granular permissions with item-type scoping
- **Audit Trail**: Complete immutable audit log for compliance

## Table of Contents

1. Core Entities
2. Versioning & Approval System
3. User Access Control
4. Data Model Schema (18 Tables)
5. Access Patterns & Queries
6. Example Scenarios
7. Implementation Guidance

---

## ID Type Strategy

- **ULID (26 char base32 timestamp + 80-bit)**: Used for all tables except Items (Clients, ItemTypes, Users, Roles, Permissions, ApprovalWorkflows, AssetSubmissions, Assets, etc.)
- **ULID120 (120-bit)**: Used for Items table and all item foreign keys (optimized for high-volume storage; see c32-utils)

---

# 1. CORE ENTITIES

## Clients (Organizations & Sub-organizations)

```
Clients
├── id (ULID, PK)
├── parent_client_id (ULID, FK) - nullable for top-level clients
├── name (VARCHAR 255)
├── slug (VARCHAR 100, unique per parent)
├── description (TEXT)
├── is_active (BOOLEAN, default: true)
├── tier (ENUM: free, professional, enterprise)
├── metadata (JSON) - custom fields per client
├── created_at (TIMESTAMP)
├── updated_at (TIMESTAMP)
└── deleted_at (TIMESTAMP, soft delete)

Indexes: parent_client_id, slug (composite with parent_client_id), is_active
```

Represents top-level organizations and their sub-organizations in a tree structure.

**Hierarchy Example**:

```
Top-Level Client: "Global Corp"
├── Sub-Client: "Global Corp - EU"
│   └── Sub-Sub-Client: "Global Corp - EU - Operations"
└── Sub-Client: "Global Corp - Americas"
```

---

## Item Types

```
ItemTypes
├── id (ULID, PK)
├── client_id (ULID, FK) - nullable if system-wide
├── name (VARCHAR 100)
├── slug (VARCHAR 100)
├── description (TEXT)
├── schema (JSON) - defines asset structure
├── is_active (BOOLEAN, default: true)
├── metadata (JSON)
├── created_at (TIMESTAMP)
├── updated_at (TIMESTAMP)
└── deleted_at (TIMESTAMP, soft delete)

Indexes: client_id, slug (composite with client_id), is_active
```

Defines the structure and categories of documents (e.g., "Invoice", "Report", "Contract", "Template").

---

## Items (Documents/Resources)

```
Items
├── id (ULID120, PK) - 120-bit sortable unique identifier
├── client_id (ULID, FK) - owning client
├── item_type_id (ULID, FK)
├── name (VARCHAR 255)
├── description (TEXT)
├── metadata (JSON)
├── is_archived (BOOLEAN, default: false)
├── is_public (BOOLEAN, default: false)
├── owner_user_id (ULID, FK)
├── current_version_id (ULID, FK) - points to current published version
├── draft_version_id (ULID, FK) - points to current draft version
├── publish_status (ENUM: draft, pending_approval, approved, published, rejected)
├── created_at (TIMESTAMP)
├── updated_at (TIMESTAMP)
├── deleted_at (TIMESTAMP, soft delete)
└── published_at (TIMESTAMP, nullable)

Indexes: client_id, item_type_id, owner_user_id, is_archived, publish_status, created_at, (client_id, item_type_id)
```

Represents individual documents owned by clients. Stores metadata only; actual content is in ItemVersions.

---

# 2. VERSIONING & APPROVAL SYSTEM

## Item Versions (Blob Storage & Versioning)

```
ItemVersions
├── id (ULID, PK)
├── item_id (ULID120, FK)
├── version_number (INT) - sequential version counter
├── content_blob (BYTEA / BLOB) - for small files
├── content_hash (VARCHAR 64) - SHA256 for deduplication
├── file_size (BIGINT) - in bytes
├── mime_type (VARCHAR 100)
├── file_path (VARCHAR 500) - external storage location (S3, GCS, etc.)
├── storage_type (ENUM: database, s3, gcs, azure_blob) - where content is stored
├── created_by_user_id (ULID, FK)
├── created_at (TIMESTAMP)
├── metadata (JSON) - version-specific metadata
└── deleted_at (TIMESTAMP, soft delete)

Composite Unique: (item_id, version_number)
Indexes: item_id, version_number, content_hash, created_at, storage_type
```

Stores versioned content blobs with deduplication support. Each version is immutable.

**Storage Strategy**:

- **Small files** (< 1MB): Store in `content_blob` (database)
- **Large files** (≥ 1MB): Store in cloud storage (`file_path`), `content_blob` remains NULL
- **Deduplication**: Identical content reuses same blob via content_hash

**Deduplication Example**:

```
User A uploads Contract.pdf (5 MB)  → ItemVersion v1 (hash: abc123, path: s3://bucket/abc123)
User B uploads same Contract.pdf     → ItemVersion v1 (hash: abc123, path: s3://bucket/abc123)
Result: Both point to same S3 object (storage saved = 5MB)
```

---

## Approval Workflows

```
ApprovalWorkflows
├── id (ULID, PK)
├── client_id (ULID, FK)
├── name (VARCHAR 100)
├── slug (VARCHAR 100)
├── description (TEXT)
├── item_type_id (ULID, FK) - nullable; if set, restricts workflow to this item type
├── approval_steps (INT) - number of sequential approval steps
├── notify_on_rejection (BOOLEAN, default: true)
├── auto_publish_on_approval (BOOLEAN, default: true)
├── is_active (BOOLEAN, default: true)
├── created_at (TIMESTAMP)
├── updated_at (TIMESTAMP)
└── deleted_at (TIMESTAMP, soft delete)

Composite Unique: (client_id, slug)
Indexes: client_id, item_type_id, is_active
```

Defines approval workflows for items. Example workflows:

- `simple_approval` - single approver
- `manager_approval` - manager reviews
- `compliance_approval` - compliance + manager (2 steps)
- `executive_sign_off` - 3-step approval (Manager → Compliance → Executive)

---

## Approval Workflow Steps

```
ApprovalWorkflowSteps
├── id (ULID, PK)
├── workflow_id (ULID, FK)
├── step_number (INT) - sequence order
├── step_name (VARCHAR 100)
├── required_role_id (ULID, FK) - role required to approve this step
├── required_permission (VARCHAR 100) - e.g., "asset:approve_level_1"
├── can_reject (BOOLEAN, default: true) - can this step reject the submission?
├── can_comment (BOOLEAN, default: true)
├── auto_escalate_hours (INT, nullable) - auto-escalate if not approved in X hours
├── order_index (INT)
└── created_at (TIMESTAMP)

Composite Unique: (workflow_id, step_number)
Indexes: workflow_id, step_number, required_role_id
```

Defines individual approval steps within a workflow.

---

## Asset Submissions (Approval Chain Instances)

```
AssetSubmissions
├── id (ULID, PK)
├── asset_id (ULID, FK) - the asset (collection) being submitted for approval
├── asset_version_id (ULID, FK, nullable) - specific asset version, or null for entire asset
├── item_id (ULID120, FK, nullable) - specific item in asset, or null for entire asset/asset_version
├── item_version_id (ULID, FK, nullable) - specific item version, or null for current item version
├── workflow_id (ULID, FK)
├── submitted_by_user_id (ULID, FK)
├── submitted_at (TIMESTAMP)
├── status (ENUM: pending, in_review, approved, rejected, published, canceled)
├── current_step (INT) - which step in workflow are we on
├── completed_at (TIMESTAMP, nullable)
├── completion_reason (VARCHAR 500, nullable) - why workflow ended
├── metadata (JSON)
└── deleted_at (TIMESTAMP, soft delete)

Composite Unique: (asset_id, asset_version_id, item_id, item_version_id, workflow_id)
Indexes: asset_id, item_id, workflow_id, status, submitted_by_user_id, submitted_at, (asset_id, status), (item_id, status)
```

Tracks each submission through the approval workflow. Can be scoped to:

- Entire asset (all items): asset_id only
- Asset version (snapshot): asset_id + asset_version_id
- Specific item: asset_id + item_id
- Specific item version: asset_id + item_id + item_version_id

---

## Approval Decisions (Individual Step Decisions)

```
ApprovalDecisions
├── id (ULID, PK)
├── submission_id (ULID, FK)
├── workflow_step_id (ULID, FK)
├── assigned_to_user_id (ULID, FK) - who needs to decide
├── decided_by_user_id (ULID, FK, nullable) - who actually made the decision
├── decision (ENUM: pending, approved, rejected, escalated)
├── decision_reason (TEXT, nullable)
├── comments (TEXT, nullable)
├── decided_at (TIMESTAMP, nullable)
├── reminder_sent_at (TIMESTAMP, nullable)
├── escalated_at (TIMESTAMP, nullable)
├── escalated_to_user_id (ULID, FK, nullable)
├── metadata (JSON)
└── created_at (TIMESTAMP)

Indexes: submission_id, assigned_to_user_id, workflow_step_id, decision, decided_at
```

Records individual approval decisions at each workflow step.

---

## Assets/Groups (Non-Hierarchical Asset Collections)

```
Assets
├── id (ULID, PK)
├── client_id (ULID, FK)
├── name (VARCHAR 255)
├── slug (VARCHAR 100)
├── description (TEXT)
├── asset_type (VARCHAR 100) - e.g., "marketing_campaign", "product_release", "compliance_bundle"
├── metadata (JSON)
├── is_active (BOOLEAN, default: true)
├── created_by_user_id (ULID, FK)
├── created_at (TIMESTAMP)
├── updated_at (TIMESTAMP)
└── deleted_at (TIMESTAMP, soft delete)

Composite Unique: (client_id, slug)
Indexes: client_id, asset_type, created_by_user_id, is_active
```

Groups items together without hierarchy (e.g., marketing campaign materials, product launch docs).

---

## Asset Members (Asset-Item Associations)

```
AssetMembers
├── id (ULID, PK)
├── asset_id (ULID, FK)
├── item_id (ULID120, FK)
├── order_index (INT) - position within asset
├── is_required (BOOLEAN, default: false) - must this asset be included?
├── added_by_user_id (ULID, FK)
├── added_at (TIMESTAMP)
├── removed_at (TIMESTAMP, nullable) - for reversible removal
└── metadata (JSON)

Composite Unique: (asset_id, item_id)
Indexes: asset_id, item_id, order_index
```

Associates items with assets in a many-to-many relationship. An asset can belong to multiple assets.

---

## Asset Versions (Package Snapshots)

```
AssetVersions
├── id (ULID, PK)
├── asset_id (ULID, FK)
├── version_number (INT) - sequential counter
├── description (TEXT)
├── asset_snapshots (JSON) - array of {item_id, asset_version_id} at time of snapshot
├── created_by_user_id (ULID, FK)
├── created_at (TIMESTAMP)
└── metadata (JSON)

Composite Unique: (asset_id, version_number)
Indexes: asset_id, version_number, created_at
```

Snapshots asset content at a point in time, capturing which versions of items were included. This enables immutable point-in-time bundles and rollback capability.

**Asset Versioning Example**:

```
Asset: "Q2 2024 Campaign"
├── Version 1 (Jan 10): {Logo v3, Brochure v2, Email v4}
├── Version 2 (Jan 20): {Logo v3, Brochure v3, Email v4, Press Kit v1}  ← Brochure updated
└── Version 3 (Feb 01): {Logo v4, Brochure v3, Email v5, Press Kit v2}  ← Logo & Email updated
```

---

# 3. USER ACCESS CONTROL

## Users

```
Users
├── id (ULID, PK)
├── client_id (ULID, FK) - primary client affiliation
├── email (VARCHAR 255, unique)
├── username (VARCHAR 100)
├── password_hash (VARCHAR 255)
├── first_name (VARCHAR 100)
├── last_name (VARCHAR 100)
├── is_active (BOOLEAN, default: true)
├── email_verified (BOOLEAN, default: false)
├── last_login_at (TIMESTAMP)
├── metadata (JSON)
├── created_at (TIMESTAMP)
├── updated_at (TIMESTAMP)
└── deleted_at (TIMESTAMP, soft delete)

Indexes: email, username, client_id, is_active
```

Represents users across the system, affiliated with a primary client.

---

## User-Client Mappings (Access to Multiple Clients)

```
UserClientAccess
├── id (ULID, PK)
├── user_id (ULID, FK)
├── client_id (ULID, FK)
├── access_type (ENUM: owner, admin, member)
├── granted_at (TIMESTAMP)
├── granted_by_user_id (ULID, FK)
├── metadata (JSON)
└── deleted_at (TIMESTAMP, soft delete)

Composite Unique: (user_id, client_id)
Indexes: user_id, client_id, access_type
```

Allows users to access multiple clients while maintaining audit trail.

---

## Roles

```
Roles
├── id (ULID, PK)
├── client_id (ULID, FK) - nullable for system roles
├── name (VARCHAR 100)
├── slug (VARCHAR 100)
├── description (TEXT)
├── is_system_role (BOOLEAN, default: false)
├── is_active (BOOLEAN, default: true)
├── metadata (JSON)
├── created_at (TIMESTAMP)
├── updated_at (TIMESTAMP)
└── deleted_at (TIMESTAMP, soft delete)

Composite Unique: (client_id, slug)
Indexes: client_id, is_system_role, is_active
```

Defines roles that can be assigned to users. System roles apply globally; client roles are specific.

**Predefined Roles**:

- `super_admin` (system-wide)
- `admin` (client-level)
- `manager` (client-level)
- `editor` (client-level)
- `viewer` (client-level)
- `approver_level_1`, `approver_level_2`, `approver_level_3` (approval workflows)

---

## Permissions

```
Permissions
├── id (ULID, PK)
├── resource_type (VARCHAR 100) - e.g., "Asset", "AssetType", "User"
├── action (ENUM: create, read, update, delete, approve, publish, reject)
├── description (TEXT)
└── created_at (TIMESTAMP)

Composite Unique: (resource_type, action)
```

Defines granular permissions (CRUD and workflow operations on resources).

**Standard Permissions**:

- `asset:create`
- `asset:read`
- `asset:update`
- `asset:delete`
- `asset:submit_for_approval`
- `asset:approve_level_1`
- `asset:approve_level_2`
- `asset:approve_level_3`
- `asset:reject`
- `asset:publish`
- `asset_type:create`
- `asset_type:read`
- `asset_type:update`
- `asset_type:delete`
- `package:create`
- `package:read`
- `package:update`
- `package:delete`
- `package:manage_members`

---

## Role-Permission Mappings

```
RolePermissions
├── id (ULID, PK)
├── role_id (ULID, FK)
├── permission_id (ULID, FK)
├── item_type_id (ULID, FK) - nullable; if set, restricts permission to this item type
├── granted_at (TIMESTAMP)
└── metadata (JSON)

Composite Unique: (role_id, permission_id, item_type_id)
Indexes: role_id, permission_id, item_type_id
```

Links roles to permissions, optionally scoped to specific item types.

---

## User-Role Assignments

```
UserRoles
├── id (ULID, PK)
├── user_id (ULID, FK)
├── role_id (ULID, FK)
├── client_id (ULID, FK) - context for role assignment
├── assigned_at (TIMESTAMP)
├── assigned_by_user_id (ULID, FK)
├── metadata (JSON)
└── deleted_at (TIMESTAMP, soft delete)

Composite Unique: (user_id, role_id, client_id)
Indexes: user_id, role_id, client_id, (user_id, client_id)
```

Assigns roles to users within a specific client context.

---

## Audit Log

```
AuditLog
├── id (BIGINT, PK, auto-increment)
├── user_id (ULID, FK) - nullable for system actions
├── client_id (ULID, FK)
├── resource_type (VARCHAR 100)
├── resource_id (ULID or ULID120)
├── action (ENUM: create, read, update, delete, approve, reject, publish)
├── old_values (JSON)
├── new_values (JSON)
├── ip_address (VARCHAR 45)
├── user_agent (TEXT)
├── timestamp (TIMESTAMP)
└── metadata (JSON)

Indexes: user_id, client_id, resource_type, resource_id, timestamp
```

Immutable audit trail for compliance and debugging. Tracks all changes to resources.

---

# 4. RELATIONSHIPS & HIERARCHIES

## Client Hierarchy

```
Top-Level Client
├── Sub-Client A
│   ├── Sub-Sub-Client A1
│   └── Sub-Sub-Client A2
└── Sub-Client B
```

**Query Pattern**:

```sql
-- Get all descendants of a client
WITH RECURSIVE client_tree AS (
  SELECT id, parent_client_id FROM Clients WHERE id = ?
  UNION ALL
  SELECT c.id, c.parent_client_id FROM Clients c
  INNER JOIN client_tree ct ON c.parent_client_id = ct.id
)
SELECT * FROM client_tree;
```

---

## Access Control Flow

```
User
  └─> User-Role Assignment
       └─> Role
            └─> Role-Permission Mapping
                 └─> Permission
                      └─> Resource (Asset, AssetType, Package)
```

---

# 5. ACCESS PATTERNS & QUERIES

## Determine if User Can Perform Action

```sql
-- Check if user can read items of type X in client Y
SELECT DISTINCT rp.permission_id
FROM UserRoles ur
JOIN Roles r ON ur.role_id = r.id
JOIN RolePermissions rp ON r.id = rp.role_id
JOIN Permissions p ON rp.permission_id = p.id
WHERE ur.user_id = ?
  AND ur.client_id = ?
  AND p.resource_type = 'Asset'
  AND p.action = 'read'
  AND (rp.item_type_id IS NULL OR rp.item_type_id = ?);
```

## List Items Accessible to User

```sql
-- Get all items user can read in client
SELECT a.*
FROM Items a
WHERE a.client_id = ?
  AND (
    a.owner_user_id = ?  -- User owns the asset
    OR EXISTS (
      SELECT 1 FROM UserRoles ur
      JOIN Roles r ON ur.role_id = r.id
      JOIN RolePermissions rp ON r.id = rp.role_id
      JOIN Permissions p ON rp.permission_id = p.id
      WHERE ur.user_id = ?
        AND ur.client_id = a.client_id
        AND p.resource_type = 'Asset'
        AND p.action = 'read'
        AND (rp.item_type_id IS NULL OR rp.item_type_id = a.item_type_id)
    )
  );
```

## Get Current Published Version of Asset

```sql
SELECT av.*
FROM ItemVersions av
JOIN Items a ON av.id = a.current_version_id
WHERE a.id = ? AND a.client_id = ? AND a.publish_status = 'published';
```

## Get Draft Version for User

```sql
SELECT av.*
FROM ItemVersions av
JOIN Items a ON av.id = a.draft_version_id
WHERE a.id = ? AND a.client_id = ? AND av.created_by_user_id = ?;
```

## List All Versions of Asset

```sql
SELECT av.* FROM ItemVersions av
WHERE av.item_id = ?
ORDER BY av.version_number DESC;
```

## Get Pending Approvals for User

```sql
-- Get all pending approvals for a user (at any scope level)
SELECT DISTINCT
  ad.id,
  asub.id as submission_id,
  CASE
    WHEN asub.item_version_id IS NOT NULL THEN 'Item Version'
    WHEN asub.item_id IS NOT NULL THEN 'Item'
    WHEN asub.asset_version_id IS NOT NULL THEN 'Asset Version'
    ELSE 'Entire Asset'
  END as approval_scope,
  COALESCE(i.name, ast.name) as subject_name,
  ws.step_name,
  asub.submitted_by_user_id,
  asub.submitted_at
FROM ApprovalDecisions ad
JOIN AssetSubmissions asub ON ad.submission_id = asub.id
JOIN ApprovalWorkflowSteps ws ON ad.workflow_step_id = ws.id
LEFT JOIN Items i ON asub.item_id = i.id
LEFT JOIN Assets ast ON asub.asset_id = ast.id
WHERE ad.assigned_to_user_id = ?
  AND ast.client_id = ?
  AND ad.decision = 'pending'
ORDER BY asub.submitted_at;
```

**Flexible Approval Scopes**:

- Entire Asset: `asset_id` only (all items and versions in asset)
- Asset Version: `asset_id + asset_version_id` (snapshot of asset)
- Specific Item: `asset_id + item_id` (item and all its versions)
- Item Version: `asset_id + item_id + item_version_id` (single item version)

## Get Items in Package with Current Versions

```sql
SELECT
  pm.order_index,
  a.id,
  a.name,
  av.version_number,
  av.content_blob,
  av.file_path
FROM AssetMembers pm
JOIN Items a ON pm.item_id = a.id
JOIN ItemVersions av ON a.current_version_id = av.id
WHERE pm.asset_id = ?
  AND a.client_id = ?
  AND a.publish_status = 'published'
ORDER BY pm.order_index;
```

## Get Approval Chain History

```sql
SELECT
  asub.id as submission_id,
  a.name as asset_name,
  ws.step_number,
  ws.step_name,
  ad.assigned_to_user_id,
  ad.decided_by_user_id,
  ad.decision,
  ad.decided_at,
  ad.comments
FROM AssetSubmissions asub
JOIN Items a ON asub.item_id = a.id
JOIN ApprovalDecisions ad ON asub.id = ad.submission_id
JOIN ApprovalWorkflowSteps ws ON ad.workflow_step_id = ws.id
WHERE asub.item_id = ?
  AND a.client_id = ?
ORDER BY ws.step_number, ad.created_at;
```

## Find Duplicate Content (via hash)

```sql
-- Find identical files (potential storage optimization opportunity)
SELECT
  content_hash,
  COUNT(*) as count,
  SUM(file_size) as total_size,
  array_agg(id) as version_ids
FROM ItemVersions
WHERE storage_type IN ('s3', 'gcs')
GROUP BY content_hash
HAVING COUNT(*) > 1;
```

---

# 6. EXAMPLE SCENARIOS & WORKFLOWS

## Scenario 1: Sub-client User Accessing Items

```
1. John (User) works for ACME Corp (Client A)
2. ACME Corp has sub-client ACME Sales (Client A1)
3. John has role "Editor" in ACME Sales
4. Editor role grants create, read, update on Items
5. John can CRUD items owned by ACME Sales (but not other clients)
```

---

## Scenario 2: Asset Type Restricted Permissions

```
1. Role: "Financial Manager"
2. Permission: read + update on "Invoice" item type only
3. User assigned Financial Manager role
4. User can read/update invoices but NOT other item types
5. User cannot create/delete invoices
```

---

## Scenario 3: Multi-Step Approval Workflow

```
Asset: "Annual Report 2024"
Asset Type: "Report"
Approval Workflow: "Compliance + Executive Sign-Off" (2 steps)

Timeline:
1. John (Editor) creates draft v1 of Annual Report
2. John submits v1 for approval
   - Submission status = 'pending'
   - Current step = 1 (Compliance Review)
   - ApprovalDecision assigned to Compliance Team
3. Sarah (Compliance Manager) reviews and approves v1
   - Submission moves to step 2
   - ApprovalDecision assigned to CFO
4. Mike (CFO) adds comments and approves v1
   - Submission status = 'approved'
   - auto_publish_on_approval triggers
   - Asset published: current_version_id = v1, publish_status = 'published'
5. All stakeholders notified of approval
```

---

## Scenario 4: Rejection & Resubmission

```
Asset: "Marketing Brief"
Approval Workflow: "Manager → Compliance" (2 steps)

Timeline:
1. User submits v1 for approval
2. Manager reviews v1 → REJECTS with feedback
   - ApprovalDecision.decision = 'rejected'
   - ApprovalDecision.comments = "Needs brand alignment review"
   - AssetSubmission.status = 'rejected'
3. User modifies asset → creates v2
4. User resubmits v2 for approval
   - New AssetSubmission created for v2
   - Previous submission remains in audit trail
5. Manager reviews v2 → APPROVES
6. Compliance reviews v2 → APPROVES
7. Asset published
```

---

## Scenario 5: Asset-Based Item Collections

```
Package: "Q2 2024 Marketing Campaign"

Contents:
├── Brand Guidelines (Asset v3, published)
├── Social Media Brief (Asset v2, published)
├── Email Template (Asset v4, published)
├── Press Kit (Asset v1, published)
└── Budget Report (Asset v2, published)

Operations:
1. Create PackageVersion(1) with snapshot of all current versions
2. Update Social Media Item → Asset v3 published
3. Create PackageVersion(2) with new snapshot
4. Remove old Budget Report v1, add Budget Report v2
5. Create PackageVersion(3)
6. Download entire package = all items + metadata
7. Export PackageVersion(1) as historical reference
```

---

## Scenario 6: Content Deduplication via Hash

```
Scenario: Multiple users upload same item template

1. User A uploads Contract_Template.pdf →
   - AssetVersion v1: file_hash = "abc123", size = 2.5MB
   - Stored in S3
2. User B uploads same file →
   - AssetVersion v2: file_hash = "abc123", size = 2.5MB
   - System detects duplicate hash
   - File pointer redirected to same S3 object (storage optimization)
3. User C edits the template, saves as v3 →
   - AssetVersion v3: file_hash = "def456", size = 2.6MB
   - New S3 object created

Result: 2 versions point to same S3 object, 1 to different object
Storage savings: ~2.5MB
```

---

## Scenario 7: Cascading Updates via asset versioning

```
Document Release Process:

Asset: "Product Launch Docs"

Event 1: Marketing updates Social Media Brief v1 → v2
- Submits v2 for approval
- Manager approves
- v2 published
- PackageVersion(2) automatically created with snapshot of updated content

Event 2: Legal updates Item Terms & Conditions v3 → v4
- Submits v4 for approval
- Compliance approves
- v4 published
- PackageVersion(3) automatically created

Benefit:
- Each asset version is immutable snapshot
- Can rollback entire package to previous state
- Track when content of bundles changed
- Compliance/audit trail for releases
```

---

## Scenario 8: Approval Chain History & Audit

```
Asset: "Data Privacy Policy"
Tracking all decisions over time:

1. v1 submitted Jan 1 10:00 AM
   - Assigned to Legal (Step 1)
   - Legal approves Jan 2 02:00 PM

2. Assigned to Compliance (Step 2)
   - Compliance approves Jan 2 03:30 PM
   - Published Jan 2 03:31 PM

3. v2 submitted Jan 15 09:00 AM (policy update)
   - Assigned to Legal (Step 1)
   - Legal REJECTS Jan 15 10:00 AM
   - Comment: "GDPR section needs legal review"

4. v3 submitted Jan 20 11:00 AM (revised)
   - Assigned to Legal (Step 1)
   - Legal approves Jan 20 02:00 PM
   - Assigned to Compliance (Step 2)
   - Compliance approves Jan 20 03:00 PM
   - Published Jan 20 03:01 PM

Audit Trail:
- All submissions, decisions, comments preserved
- Timestamps and decision makers recorded
- Complete history for compliance review
```

---

# 7. IMPLEMENTATION GUIDANCE

## Database Setup

**Technology**: PostgreSQL 12+ (supports JSON, recursive CTEs, row-level security)

**Features Required**:

- JSON data type for metadata fields
- Recursive CTEs for client hierarchy traversal
- Row-Level Security (RLS) for tenant isolation
- Full-text search (optional, for asset content search)
- Soft deletes via `deleted_at` timestamp

---

## ID Type Strategy

### ULID (128-bit - Standard)

Used for: Clients, ItemTypes, Users, Roles, Permissions, ApprovalWorkflows, ApprovalWorkflowSteps, AssetSubmissions, ApprovalDecisions, Assets, AssetMembers, AssetVersions, UserRoles, UserClientAccess, RolePermissions

**Characteristics**:

- 128-bit sortable unique identifier
- Crockford base32 encoding (26 characters)
- Lexicographically sortable
- Distributed generation (no central database)

### ULID120 (120-bit - Asset-Optimized)

Used for: Items table (PK) and all asset foreign keys (ItemVersions.item_id, AssetSubmissions.item_id, AssetMembers.item_id, AuditLog.resource_id when pointing to asset)

**Characteristics**:

- 120-bit sortable unique identifier (c32-utils implementation)
- Smaller footprint than ULID (3 characters shorter)
- Maintains sortability
- Optimized for high-volume document storage

---

## Versioning & Blob Storage Strategy

### Small Files (< 1MB)

- Store `content_blob` in database
- Keep `file_path` as NULL
- Faster retrieval, no S3 round trips
- Best for templates, PDFs, Word docs

### Large Files (≥ 1MB)

- Store in cloud (S3/GCS/Azure Blob)
- Populate `file_path`
- Keep `content_blob` as NULL
- Retrieve via pre-signed URLs or direct download

### Deduplication

- Always compute SHA256 hash of content
- Check if hash already exists in ItemVersions
- If duplicate found, reuse `file_path` (same S3 object)
- Saves storage for identical content
- Track reference count to know when to delete unused S3 objects

---

## Approval Workflow Design

### Multi-Level Approval Scopes

The AssetSubmissions table supports flexible approval at multiple levels:

**1. Entire Asset** (`asset_id` only)

- Approves all items and all versions in the asset
- Use case: Release entire collection of items
- Example: Approve "Q4 Marketing Campaign" asset with all items

**2. Asset Version** (`asset_id + asset_version_id`)

- Approves a specific snapshot of the asset
- Use case: Release specific version of asset bundle
- Example: Approve "v3" of "Q4 Marketing Campaign"

**3. Specific Item** (`asset_id + item_id`)

- Approves a specific item and all its versions
- Use case: Approve individual item within asset
- Example: Approve "Logo" item in "Q4 Marketing Campaign"

**4. Item Version** (`asset_id + item_id + item_version_id`)

- Approves a specific version of a specific item
- Use case: Granular control over individual versions
- Example: Approve "Logo v2" in "Q4 Marketing Campaign"

### Sequential Steps

- Steps execute in order
- Must complete step N before moving to N+1
- Parallel reviewers optional (multiple users with same role)
- Cannot skip steps

### Escalation

- Auto-escalate after X hours of no decision
- Notify escalation path with reminders
- Track who escalated and when
- Escalation marked in ApprovalDecisions

### Notifications

- Send on submission
- Send on approval/rejection/escalation
- Include decision comments
- Link to subject (asset/version/item/version) for quick review

### Permissions

- `asset:submit_for_approval` - can submit for review
- `asset:approve_level_1`, `asset:approve_level_2`, etc. - can approve specific steps
- `asset:reject` - can reject submission
- `asset:publish` - can manually publish (bypass workflow if needed)
- `asset:manage_workflows` - can create/edit approval workflows

---

## asset versioning Strategy

### When to Create asset version

- When a asset member is added/removed
- When an asset version in the package is updated
- Manually by user (snapshot operation)

### What Gets Stored

- `asset_snapshots` = JSON array of `{item_id, asset_version_id}`
- Captures exact versions at point in time
- Not "latest versions" - specific versions locked

### Use Cases

- Release bundles (marketing materials, product docs)
- Compliance snapshots (what was approved on this date)
- Change tracking (compare v1 vs v2 of package)
- Rollback capability (reference old asset version)

---

## Access Control Best Practices

### Soft Deletes

- Use `deleted_at` timestamps instead of hard deletes
- Enables data recovery
- Maintains audit trail integrity
- Query with `WHERE deleted_at IS NULL`

### Row-Level Security

- Implement database policies to prevent cross-tenant access
- Every query must filter by `client_id`
- Use PostgreSQL RLS if available
- Alternative: enforce in application layer

### Client Isolation

- Never trust user input for client ID
- Always fetch client ID from authenticated session
- Verify user has access to that client via UserClientAccess
- Scope all queries to user's accessible clients

### Asset Type Permissions

- Permissions can be scoped to specific item types
- RolePermission.item_type_id = NULL means all types
- RolePermission.item_type_id = X means only type X
- Evaluate during permission check

### Approval Role Separation

- Assign approvers from different departments/roles
- Prevent conflicts of interest
- Require different role at each step
- Document separation of duties

---

## Performance Optimization

### Indexes

Ensure these indexes exist:

- Clients: (parent_client_id), (is_active), (slug, parent_client_id)
- Items: (client_id), (item_type_id), (publish_status), (client_id, item_type_id)
- ItemVersions: (item_id), (version_number), (content_hash), (storage_type)
- ApprovalDecisions: (submission_id), (assigned_to_user_id), (decision)
- AssetSubmissions: (item_id), (status), (submitted_at)
- Assets: (client_id), (asset_type)
- AssetMembers: (asset_id), (item_id), (order_index)
- Users: (email), (client_id)
- UserRoles: (user_id), (client_id)
- Roles: (client_id), (is_system_role)
- RolePermissions: (role_id), (permission_id)
- AuditLog: (user_id), (client_id), (resource_type), (timestamp)

### Query Optimization

- Use `EXPLAIN ANALYZE` to verify index usage
- Limit recursive CTEs with depth constraints
- Paginate large result sets
- Cache permission checks (invalidate on role/permission changes)
- Consider materialized views for complex permission queries
- Use connection pooling for database efficiency

### Storage Optimization

- Monitor ItemVersions for unused duplicate hashes
- Delete S3 objects with zero remaining references
- Archive old soft-deleted records (older than N years)
- Compress large blobs before storage
- Use database partitioning by client_id or date if >1B rows

---

## Security Considerations

1. **Soft Deletes**: Use `deleted_at` timestamps instead of hard deletes for data recovery
2. **Row-Level Security**: Implement database policies to prevent cross-tenant data leaks
3. **Audit Trail**: Track all modifications with user, timestamp, and old/new values
4. **Password Hashing**: Store hashed passwords only (bcrypt/argon2, never plaintext)
5. **Approval Separation**: Assign approvers from different roles/departments
6. **Scope Isolation**: Queries must always filter by `client_id` to prevent cross-tenant access
7. **Content Immutability**: Asset versions are immutable; new versions must be created
8. **Blob Storage Security**: Store large blobs in secure cloud storage with encryption at rest and in transit
9. **Access Token Expiration**: Implement short-lived tokens for file downloads
10. **Sensitive Data**: Never log full file contents, only hashes and paths

---

## Schema Summary

| Entity                | Purpose                 | PK Type | Key Features                                           |
| --------------------- | ----------------------- | ------- | ------------------------------------------------------ |
| Clients               | Organizations           | ULID    | Hierarchical, tenant isolation                         |
| ItemTypes             | Document categories     | ULID    | Custom schema, item type definitions                   |
| Items                 | Documents               | ULID120 | Versioning, publishing, ownership                      |
| ItemVersions          | Content storage         | ULID    | Blobs, hashing, deduplication                          |
| ApprovalWorkflows     | Workflow templates      | ULID    | Sequential steps, roles-based                          |
| ApprovalWorkflowSteps | Workflow steps          | ULID    | Step sequencing, escalation                            |
| AssetSubmissions      | Submission instances    | ULID    | Multi-level approval (asset/version/item/item-version) |
| ApprovalDecisions     | Individual decisions    | ULID    | Decision, comments, audit trail                        |
| Assets                | Asset groups            | ULID    | Non-hierarchical, collections                          |
| AssetMembers          | asset memberships       | ULID    | Asset-to-package mapping                               |
| AssetVersions         | Package snapshots       | ULID    | Immutable snapshots, rollback                          |
| Users                 | System users            | ULID    | Authentication, primary client                         |
| UserClientAccess      | Multi-client access     | ULID    | Access types, audit trail                              |
| Roles                 | Role definitions        | ULID    | System and client-scoped                               |
| Permissions           | Permission definitions  | ULID    | Resource types and actions                             |
| RolePermissions       | Role-permission mapping | ULID    | Asset-type scoping                                     |
| UserRoles             | User role assignments   | ULID    | Per-client context                                     |
| AuditLog              | Change history          | BIGINT  | Immutable, timestamp indexed                           |

---

## Common Implementation Patterns

### Create a New Asset

```
1. INSERT Asset (name, item_type_id, client_id, owner_user_id, publish_status='draft')
2. INSERT AssetVersion (item_id, version_number=1, content_blob, created_by_user_id)
3. UPDATE Asset SET draft_version_id = version.id
4. INSERT AuditLog (action='create', resource_type='Asset', ...)
```

### Submit Asset for Approval

```
1. INSERT AssetSubmission (item_id, asset_version_id, workflow_id, submitted_by_user_id)
2. Get ApprovalWorkflowSteps for workflow (ordered by step_number)
3. INSERT ApprovalDecisions for first step (assigned_to_user_id from role membership)
4. UPDATE Asset SET publish_status='pending_approval'
5. Send notifications to assigned approvers
```

### Approve & Auto-Publish

```
1. UPDATE ApprovalDecision SET decision='approved', decided_by_user_id, decided_at
2. Check if all previous steps are approved
3. If more steps: INSERT ApprovalDecision for next step
4. If no more steps & auto_publish_on_approval=true:
   - UPDATE Asset SET current_version_id, publish_status='published', published_at
5. UPDATE AssetSubmission SET status='published'
6. INSERT AuditLog (action='publish', ...)
7. Send notifications to stakeholders
```

### Create asset version

```
1. Query AssetMembers for asset_id (ordered by order_index)
2. For each member, get current Asset and current_version_id
3. Build JSON: [{item_id: X, asset_version_id: Y}, ...]
4. INSERT PackageVersion (asset_id, version_number=next, asset_snapshots=JSON)
5. INSERT AuditLog (action='create', resource_type='PackageVersion', ...)
```

---

## Migration Path

### Phase 1: Foundation (Week 1-2)

- Create Clients, ItemTypes, Items, ItemVersions tables
- Implement user authentication and basic CRUD operations
- Test hierarchical client queries

### Phase 2: Access Control (Week 3-4)

- Create Users, Roles, Permissions, UserRoles, RolePermissions, UserClientAccess
- Implement permission checking in application
- Add AuditLog table and trigger logging
- Test role-based access patterns

### Phase 3: Approval Workflows (Week 5-6)

- Create ApprovalWorkflows, ApprovalWorkflowSteps, AssetSubmissions, ApprovalDecisions
- Implement workflow state machine
- Build approval UI and notifications
- Test multi-step workflows and escalations

### Phase 4: Assets (Week 7-8)

- Create Assets, AssetMembers, AssetVersions
- Implement package snapshot logic
- Build package download/export functionality
- Test version history and rollback scenarios

### Phase 5: Polish & Security (Week 9-10)

- Optimize indexes
- Implement row-level security
- Security testing and penetration testing
- Performance tuning
- Documentation and runbooks

---
