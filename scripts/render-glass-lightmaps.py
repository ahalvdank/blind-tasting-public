"""Render neutral studio reflection references for the live Blender glass meshes.

Run: blender -b --python scripts/render-glass-lightmaps.py
The PNGs are lightmap sources. Wine geometry and motion stay live in WebGL.
"""

from math import pi
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "glass"
SHAPES = {
    "standard": (0.115, 0.15),
    "flute": (0.116, 0.16),
    "port": (0.0865, 0.125),
}


def material(name, color, roughness, transmission=0, ior=1.45):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    shader = result.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Transmission Weight"].default_value = transmission
    shader.inputs["IOR"].default_value = ior
    return result


def area(name, location, target, width, height, energy):
    bpy.ops.object.light_add(type="AREA", location=location)
    light = bpy.context.object
    light.name = name
    light.rotation_euler = (Vector(target) - light.location).to_track_quat("-Z", "Y").to_euler()
    light.data.shape = "RECTANGLE"
    light.data.size = width
    light.data.size_y = height
    light.data.energy = energy


def setup_studio(shape, target_y, frame_half_height):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(OUT / f"{shape}.glb"))
    glass = material("Crystal · IOR 1.52", (1, 1, 1), .018, 1, 1.52)
    for name in ("Bowl", "Stem", "Foot"):
        obj = bpy.data.objects[name]
        obj.data.materials.clear()
        obj.data.materials.append(glass)

    floor = material("Matte neutral floor", (.84, .85, .83), .73)
    bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0, -.001))
    bpy.context.object.data.materials.append(floor)
    backplate = material("Neutral backplate", (.85, .86, .84), .9)
    bpy.ops.mesh.primitive_plane_add(size=2, location=(0, .35, .28), rotation=(pi / 2, 0, 0))
    bpy.context.object.data.materials.append(backplate)

    world = bpy.data.worlds.new("Neutral ambient")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes.get("Background").inputs["Color"].default_value = (.67, .69, .68, 1)
    world.node_tree.nodes.get("Background").inputs["Strength"].default_value = .35
    area("Left studio card", (-.18, -.02, .18), (0, 0, .15), .065, .26, 5)
    area("Right studio card", (.20, .03, .17), (0, 0, .15), .035, .19, 2)
    area("Overhead fill", (0, -.05, .39), (0, 0, .12), .26, .16, 2)

    bpy.ops.object.camera_add(location=(.10, -.55, target_y + .115))
    camera = bpy.context.object
    camera.rotation_euler = (Vector((0, 0, target_y)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = frame_half_height * 2
    bpy.context.scene.camera = camera

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1059
    scene.render.resolution_y = 1347
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = -.5
    scene.render.image_settings.file_format = "PNG"


for shape, (target_y, frame_half_height) in SHAPES.items():
    setup_studio(shape, target_y, frame_half_height)
    bpy.context.scene.render.filepath = str(OUT / f"{shape}-lightmap.png")
    bpy.ops.render.render(write_still=True)
