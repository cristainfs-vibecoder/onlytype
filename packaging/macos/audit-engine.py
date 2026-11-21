#!/usr/bin/env python3
"""Verify every OCI blob and the exact approved upstream image before packaging."""
import hashlib, json, re, sys, tarfile
EXPECTED = 'sha256:22fc0082188a4785f0b66a47d7d8bbc84af1031837e45f8e951c777aaf957c6b'
with tarfile.open(sys.argv[1], 'r:*') as archive:
    members = archive.getmembers()
    names = [m.name.rstrip('/') for m in members]
    if len(names) != len(set(names)):
        raise ValueError('Duplicate archive entry')
    for m in members:
        if not (m.isfile() or m.isdir()) or m.name.startswith('/') or '..' in m.name.split('/'):
            raise ValueError('Unsafe archive entry')
    def read_json(name):
        m = archive.getmember(name)
        if not m.isfile() or m.size > 65536:
            raise ValueError('Oversized OCI metadata')
        return json.load(archive.extractfile(m))
    index = read_json('index.json')
    if {m['digest'] for m in index['manifests']} != {EXPECTED, 'sha256:91851d727a900a1207c7605bf128019b303dc66b67ae66a5424994e710c3884d'}:
        raise ValueError('Unapproved engine origin')
    root_path = 'blobs/sha256/' + EXPECTED.split(':')[1]
    manifest = read_json(root_path)
    config_path = 'blobs/sha256/' + manifest['config']['digest'].split(':')[1]
    config = read_json(config_path)
    if config['architecture'] != 'arm64' or config['os'] != 'linux':
        raise ValueError('Wrong engine architecture')
    if any(re.search(r'(SECRET|PASSWORD|TOKEN|API_KEY)', v.split('=', 1)[0]) for v in config['config'].get('Env', [])):
        raise ValueError('Private engine configuration')
    if not any('PACKAGE_VERSION=10.0.0-169' in h.get('created_by', '') for h in config.get('history', [])):
        raise ValueError('Wrong engine version')
    blobs = {root_path, config_path} | {'blobs/sha256/' + l['digest'].split(':')[1] for l in manifest['layers']}
    attestation_path = 'blobs/sha256/91851d727a900a1207c7605bf128019b303dc66b67ae66a5424994e710c3884d'
    attestation = read_json(attestation_path)
    blobs |= {attestation_path, 'blobs/sha256/' + attestation['config']['digest'].split(':')[1]} | {'blobs/sha256/' + l['digest'].split(':')[1] for l in attestation['layers']}
    permitted = blobs | {'manifest.json', 'index.json', 'oci-layout', 'blobs', 'blobs/sha256'}
    if set(names) != permitted:
        raise ValueError('Unlisted engine archive content')
    docker_manifest = read_json('manifest.json')
    if len(docker_manifest) != 1 or docker_manifest[0]['Config'] != config_path or docker_manifest[0]['Layers'] != ['blobs/sha256/' + l['digest'].split(':')[1] for l in manifest['layers']]:
        raise ValueError('Divergent Docker manifest')
    for path in blobs:
        digest = hashlib.sha256()
        with archive.extractfile(path) as stream:
            while True:
                data = stream.read(1024 * 1024)
                if not data:
                    break
                digest.update(data)
        if digest.hexdigest() != path.split('/')[-1]:
            raise ValueError('Divergent engine blob')
    print(json.dumps({'verified': True, 'imageId': EXPECTED, 'architecture': 'arm64', 'engineVersion': '10.0.0-169', 'layers': [l['digest'] for l in manifest['layers']], 'personalDataLayersIncluded': False}))
