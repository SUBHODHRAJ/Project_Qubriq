-- Qubriq Network Disruption Intelligence permissions

INSERT INTO Permissions
(Code, Module, Action, Description)
VALUES
(
    'network.disruptions.read',
    'NetworkDisruptions',
    'Read',
    'View network disruption reports and shipment impact'
),
(
    'network.disruptions.manage',
    'NetworkDisruptions',
    'Manage',
    'Create, update and resolve network disruptions'
)
ON DUPLICATE KEY UPDATE
Module = VALUES(Module),
Action = VALUES(Action),
Description = VALUES(Description);

-- Admin receives all permissions.
INSERT INTO RolePermissions
(RoleId, PermissionId, IsAllowed, AssignedAtUtc)
SELECT
    r.Id,
    p.Id,
    TRUE,
    UTC_TIMESTAMP(6)
FROM Roles r
CROSS JOIN Permissions p
WHERE r.Name = 'Admin'
  AND p.Code IN (
      'network.disruptions.read',
      'network.disruptions.manage'
  )
ON DUPLICATE KEY UPDATE
IsAllowed = TRUE;

-- Operations & Dispatcher receives both permissions.
INSERT INTO RolePermissions
(RoleId, PermissionId, IsAllowed, AssignedAtUtc)
SELECT
    r.Id,
    p.Id,
    TRUE,
    UTC_TIMESTAMP(6)
FROM Roles r
JOIN Permissions p
    ON p.Code IN (
        'network.disruptions.read',
        'network.disruptions.manage'
    )
WHERE r.Name = 'OperationsDispatcher'
ON DUPLICATE KEY UPDATE
IsAllowed = TRUE;
