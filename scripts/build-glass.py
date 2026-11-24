"""Export thin-walled M1 tasting glasses as compact glTF binaries.

Run with: blender -b --python scripts/build-glass.py
All dimensions are metres. The wine volume is rendered separately at runtime.
"""

from math import cos, pi, sin
from pathlib import Path

import bpy


SEGMENTS = 96
OUTPUT_DIR = Path(__file__).resolve().parents[1] / "public" / "glass"


def smooth_profile(profile: list[tuple[float, float]]) -> list[tuple[float, float]]:
    points = []
    for index in range(len(profile) - 1):
        previous = profile[max(0, index - 1)]
        start = profile[index]
        end = profile[index + 1]
        following = profile[min(len(profile) - 1, index + 2)]
        for sample in range(8):
            t = sample / 8
            t2 = t * t
            t3 = t2 * t
            point = tuple(0.5 * (
                2 * start[axis]
                + (-previous[axis] + end[axis]) * t
                + (2 * previous[axis] - 5 * start[axis] + 4 * end[axis] - following[axis]) * t2
                + (-previous[axis] + 3 * start[axis] - 3 * end[axis] + following[axis]) * t3
            ) for axis in range(2))
            points.append((max(0.0005, point[0]), point[1]))
    points.append(profile[-1])
    return points


def lathe(name: str, profile: list[tuple[float, float]], material: bpy.types.Material) -> None:
    profile = smooth_profile(profile)
    vertices = [
        (radius * cos(2 * pi * side / SEGMENTS), radius * sin(2 * pi * side / SEGMENTS), height)
        for radius, height in profile
        for side in range(SEGMENTS)
    ]
    faces = []
    for ring in range(len(profile) - 1):
        for side in range(SEGMENTS):
            following = (side + 1) % SEGMENTS
            faces.append((
                ring * SEGMENTS + side,
                ring * SEGMENTS + following,
                (ring + 1) * SEGMENTS + following,
                (ring + 1) * SEGMENTS + side,
            ))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for polygon in mesh.polygons:
        polygon.use_smooth = True


glass = bpy.data.materials.new("Clear glass · IOR 1.52")
glass.use_nodes = True
principled = glass.node_tree.nodes.get("Principled BSDF")
principled.inputs["Base Color"].default_value = (1, 1, 1, 1)
principled.inputs["Roughness"].default_value = 0.025
principled.inputs["IOR"].default_value = 1.52
principled.inputs["Transmission Weight"].default_value = 1.0

def export_glass(
    shape: str,
    bowl: list[tuple[float, float]],
    stem: list[tuple[float, float]],
    foot: list[tuple[float, float]],
) -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    lathe("Bowl", bowl, glass)
    lathe("Stem", stem, glass)
    lathe("Foot", foot, glass)
    output = OUTPUT_DIR / f"{shape}.glb"
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=str(output), export_format="GLB", use_selection=True,
        export_apply=True, export_yup=True,
    )
    print(f"Exported {output}")


# Approximately 220 mm tall standard tasting glass; 94 mm bowl, 75 mm mouth, 0.8 mm wall.
export_glass("standard", [
    (0.001, 0.095), (0.016, 0.097), (0.029, 0.102), (0.039, 0.115),
    (0.045, 0.136), (0.047, 0.158), (0.046, 0.175), (0.042, 0.197),
    (0.0386, 0.217), (0.0385, 0.219), (0.0378, 0.2193),
    (0.0377, 0.218), (0.0412, 0.196), (0.0452, 0.174),
    (0.0462, 0.158), (0.0442, 0.136), (0.0382, 0.116),
    (0.028, 0.104), (0.015, 0.099), (0.001, 0.097),
], [
    (0.001, 0.011), (0.011, 0.013), (0.007, 0.018),
    (0.0031, 0.029), (0.0031, 0.077), (0.004, 0.088),
    (0.009, 0.095), (0.001, 0.096),
], [
    (0.001, 0.002), (0.036, 0.002), (0.048, 0.003),
    (0.050, 0.005), (0.048, 0.007), (0.039, 0.009),
    (0.017, 0.011), (0.008, 0.014), (0.001, 0.014),
])

# 232 mm tall Champagne flute; 54 mm bowl, 48.5 mm mouth, 0.8 mm wall.
export_glass("flute", [
    (0.001, 0.091), (0.011, 0.093), (0.019, 0.101),
    (0.023, 0.118), (0.026, 0.145), (0.027, 0.175),
    (0.0264, 0.198), (0.0248, 0.227), (0.0247, 0.231),
    (0.0243, 0.232), (0.0239, 0.2314), (0.0240, 0.227),
    (0.0256, 0.198), (0.0262, 0.175), (0.0252, 0.145),
    (0.0222, 0.118), (0.0182, 0.101), (0.0102, 0.094),
    (0.001, 0.092),
], [
    (0.001, 0.011), (0.009, 0.014), (0.005, 0.019),
    (0.0026, 0.028), (0.0026, 0.075), (0.0032, 0.084),
    (0.007, 0.091), (0.001, 0.092),
], [
    (0.001, 0.002), (0.031, 0.002), (0.040, 0.003),
    (0.041, 0.005), (0.039, 0.007), (0.031, 0.009),
    (0.014, 0.011), (0.006, 0.014), (0.001, 0.014),
])

# 173 mm tall short Port glass; 78 mm bowl, 56 mm mouth, 0.8 mm wall.
export_glass("port", [
    (0.001, 0.063), (0.014, 0.065), (0.026, 0.071),
    (0.035, 0.090), (0.039, 0.120), (0.0375, 0.143),
    (0.032, 0.162), (0.0285, 0.170), (0.0283, 0.172),
    (0.0280, 0.173), (0.0276, 0.172), (0.0277, 0.170),
    (0.0312, 0.162), (0.0367, 0.143), (0.0382, 0.120),
    (0.0342, 0.090), (0.0252, 0.071), (0.0132, 0.066),
    (0.001, 0.064),
], [
    (0.001, 0.011), (0.010, 0.013), (0.006, 0.018),
    (0.0031, 0.027), (0.0031, 0.048), (0.004, 0.057),
    (0.008, 0.063), (0.001, 0.064),
], [
    (0.001, 0.002), (0.030, 0.002), (0.042, 0.003),
    (0.043, 0.005), (0.041, 0.007), (0.032, 0.009),
    (0.015, 0.011), (0.007, 0.014), (0.001, 0.014),
])
