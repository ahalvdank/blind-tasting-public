"""Render a label-free yeast aroma token with Blender's procedural geometry.

The 768 px render goes to .cache/; ship it through the same 256 px WebP step as every other token:
  node --input-type=module -e "const { token } = await import('./scripts/images/normalize.mjs');
    await token('.cache/images/yeast-granules-render.png', 'public/aromas/yeast-granules-render.webp');"
"""

import math
import random
from pathlib import Path

import bpy
from mathutils import Euler, Vector


OUTPUT = Path(__file__).resolve().parents[1] / ".cache/images/yeast-granules-render.png"
rng = random.Random(260925)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 80
scene.render.resolution_x = 768
scene.render.resolution_y = 768
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False
scene.render.filepath = str(OUTPUT)
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = 0

world = bpy.data.worlds.new("neutral studio world")
scene.world = world
world.use_nodes = True
world.node_tree.nodes.get("Background").inputs[0].default_value = (0.88, 0.88, 0.88, 1)
world.node_tree.nodes.get("Background").inputs[1].default_value = 0.6

white = bpy.data.materials.new("neutral white sweep")
white.diffuse_color = (0.95, 0.95, 0.95, 1)
white.use_nodes = True
white.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.95, 0.95, 0.95, 1)
white.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = 0.88
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.005))
bpy.context.object.name = "white sweep"
bpy.context.object.data.materials.append(white)

colors = [
    (0.25, 0.14, 0.06, 1),
    (0.31, 0.19, 0.09, 1),
    (0.37, 0.24, 0.12, 1),
    (0.43, 0.29, 0.16, 1),
    (0.49, 0.34, 0.20, 1),
]
materials = []
for n, color in enumerate(colors):
    mat = bpy.data.materials.new(f"yeast granule {n}")
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = 0.91
    shader.inputs["Subsurface Weight"].default_value = 0.035
    tex = mat.node_tree.nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = 120
    tex.inputs["Detail"].default_value = 2
    bump = mat.node_tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.13
    bump.inputs["Distance"].default_value = 0.002
    mat.node_tree.links.new(tex.outputs["Fac"], bump.inputs["Height"])
    mat.node_tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    materials.append(mat)

bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
template = bpy.context.object
base_vertices = [v.co.copy() for v in template.data.vertices]
base_faces = [tuple(p.vertices) for p in template.data.polygons]
bpy.data.objects.remove(template, do_unlink=True)

vertices = []
faces = []
face_materials = []
for i in range(750):
    angle = rng.uniform(0, math.tau)
    distance = min(0.69, abs(rng.gauss(0, 0.29)))
    x = math.cos(angle) * distance * 1.06
    y = math.sin(angle) * distance * 0.76
    height = max(0, 1 - (distance / 0.72) ** 1.8)
    z = 0.012 + height * rng.random() ** 0.62 * 0.16
    radius = rng.uniform(0.012, 0.021)
    sx = radius * rng.uniform(1.15, 1.65)
    sy = radius * rng.uniform(0.65, 1.05)
    sz = radius * rng.uniform(0.45, 0.78)
    rotation = Euler((rng.random() * math.tau, rng.random() * math.tau, rng.random() * math.tau)).to_matrix()
    offset = len(vertices)
    for v in base_vertices:
        p = Vector((v.x * sx, v.y * sy, v.z * sz))
        p = rotation @ p
        vertices.append((x + p.x, y + p.y, z + p.z))
    material = rng.randrange(len(materials))
    for f in base_faces:
        faces.append(tuple(offset + j for j in f))
        face_materials.append(material)

mesh = bpy.data.meshes.new("750 irregular yeast granules")
mesh.from_pydata(vertices, [], faces)
mesh.update()
for mat in materials:
    mesh.materials.append(mat)
for polygon, material in zip(mesh.polygons, face_materials):
    polygon.material_index = material
    polygon.use_smooth = True
obj = bpy.data.objects.new("loose dry active yeast", mesh)
bpy.context.collection.objects.link(obj)

def area(name, xyz, power, size):
    light = bpy.data.lights.new(name, "AREA")
    light.energy = power
    light.shape = "DISK"
    light.size = size
    o = bpy.data.objects.new(name, light)
    bpy.context.collection.objects.link(o)
    o.location = xyz
    o.rotation_euler = (Vector((0, 0, 0)) - o.location).to_track_quat("-Z", "Y").to_euler()


area("large softbox left", (-1.5, -1.2, 2.6), 360, 2.2)
area("soft fill right", (1.6, 0.4, 1.8), 150, 1.6)

camera_data = bpy.data.cameras.new("camera")
camera = bpy.data.objects.new("camera", camera_data)
bpy.context.collection.objects.link(camera)
camera.location = (0, -1.9, 1.95)
camera.rotation_euler = (Vector((0, 0, 0.04)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera_data.type = "ORTHO"
camera_data.ortho_scale = 1.25
scene.camera = camera

bpy.ops.render.render(write_still=True)
