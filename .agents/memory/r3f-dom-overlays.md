---
name: React Three Fiber DOM overlays
description: A renderer lifecycle issue found in Sustainers when Drei HTML portals were mounted for dynamic room labels and hotspot markers.
---
In the Sustainers explorer, Drei `Html` labels/markers inside the R3F Canvas repeatedly triggered React's “synchronously unmount a root while React was already rendering” warning. Removing the DOM portals and using scene-native meshes for markers plus a normal React overlay for hover labels cleared the warning on a fresh explorer load.

**Why:** the 3D scene contains many dynamic markers and labels; separate DOM roots add fragile lifecycle interactions during R3F commits.

**How to apply:** for frequently mounted or conditionally rendered annotations in R3F, prefer meshes/sprites and keep interactive text panels in the surrounding React tree. Recheck screen-reader and keyboard access when moving interactions out of DOM buttons.
