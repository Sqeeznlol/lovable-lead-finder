import importlib.util, os
spec = importlib.util.spec_from_file_location('p', os.path.join(os.path.dirname(__file__), 'pruefen.py'))
p = importlib.util.module_from_spec(spec); spec.loader.exec_module(p)
text = 'Titel\fArt. 19 Grundmasse\n W2  Ausnützung 40 %  Grundabstand 5,0 m\f'
assert p.pruefe({'artikel': {'grundmasse': 'Art. 19 (S. 2)'}, 'zonen': {'W2': {'az': 0.4, 'abstand': 5}}}, text) == (3, [])
g, f = p.pruefe({'artikel': {'grundmasse': 'Art. 19 (S. 1)'}, 'zonen': {'W3': {'az': 0.55}}}, text)
assert len(f) == 3, f
print('ok')
