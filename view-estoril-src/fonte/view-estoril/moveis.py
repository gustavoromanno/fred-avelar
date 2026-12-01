# Móveis de cada planta, em pixels da planta recortada (plantas/<id>.png): (tipo, u0, v0, u1, v1, lado).
# lado: onde fica a cabeceira (cama), o encosto (sofá) ou o fundo (bancada, vaso, pia): n (v0), s (v1), o (u0), l (u1).
# Para 'bloco', o lado é a altura em metros. O tampo de cada peça leva o desenho do folder.
MOVEIS = {
    'q1': [
        ('bancada', 12, 60, 62, 300, 'o'), ('bancada', 12, 305, 62, 430, 'o'),
        ('mesa', 180, 15, 255, 210, None),
        ('sofa', 140, 288, 215, 430, 'o'), ('painel', 312, 288, 345, 440, 'o'),
        ('cama', 360, 355, 545, 435, 'o'), ('armario', 455, 232, 590, 282, None),
        ('armario', 683, 143, 815, 195, None), ('cama', 645, 250, 815, 400, 'l'),
        ('vaso', 442, 12, 478, 70, 'n'), ('vaso', 676, 12, 712, 70, 'n'),
        ('pia', 380, 12, 435, 60, 'n'), ('pia', 605, 12, 660, 60, 'n'),
    ],
    'q2a': [
        ('cama', 45, 190, 215, 350, 'o'), ('armario', 38, 422, 278, 455, None),
        ('armario', 292, 252, 412, 300, None),
        ('cama', 295, 360, 375, 550, 's'), ('cama', 418, 360, 500, 550, 's'),
        ('painel', 518, 240, 555, 470, 'l'), ('sofa', 700, 262, 765, 460, 'l'),
        ('mesa', 595, 15, 670, 190, None),
        ('bancada', 855, 140, 915, 400, 'l'), ('bancada', 855, 415, 920, 555, 'l'),
        ('vaso', 157, 15, 195, 75, 'n'), ('vaso', 400, 15, 440, 75, 'n'),
        ('pia', 210, 15, 265, 65, 'n'), ('pia', 455, 15, 500, 65, 'n'),
    ],
    'q2b': [
        ('bancada', 12, 60, 62, 272, 'o'), ('bancada', 12, 275, 62, 390, 'o'),
        ('mesa', 150, 18, 210, 185, None),
        ('bloco', 130, 235, 180, 390, 0.9), ('sofa', 275, 190, 340, 375, 'l'),
        ('vaso', 410, 250, 452, 290, 'l'), ('pia', 420, 180, 460, 225, 'l'),
        ('armario', 555, 100, 660, 145, None),
        ('cama', 470, 215, 548, 385, 's'), ('cama', 592, 215, 668, 385, 's'),
        ('armario', 632, 22, 900, 58, None), ('cama', 720, 88, 915, 245, 'l'),
        ('bloco', 690, 300, 745, 365, 0.75),
        ('vaso', 868, 355, 910, 395, 'l'), ('pia', 880, 300, 920, 340, 'l'),
    ],
    'q3': [
        ('cama', 275, 15, 445, 95, 'o'), ('cama', 275, 160, 445, 240, 'o'), ('armario', 512, 15, 555, 160, None),
        ('armario', 15, 150, 265, 200, None), ('cama', 20, 285, 200, 365, 'o'),
        ('cama', 182, 435, 335, 620, 's'), ('armario', 378, 435, 420, 600, None),
        ('vaso', 430, 405, 490, 460, 'o'), ('pia', 430, 345, 480, 395, 'o'),
        ('vaso', 15, 465, 70, 510, 'o'), ('pia', 15, 385, 60, 430, 'o'),
        ('mesa', 635, 15, 710, 190, None),
        ('painel', 568, 340, 605, 495, 'l'), ('sofa', 715, 285, 785, 495, 'l'), ('bloco', 775, 220, 805, 380, 1.0),
        ('bancada', 865, 145, 918, 370, 'l'), ('bancada', 860, 375, 918, 480, 'l'),
    ],
}

# plantas em vaso (modelos CC0 do Poly Haven em public/modelos/real/): (modelo, u, v, altura em m)
PLANTAS_VASO = {
    'q1': [('potted_plant_02', 300, 410, 0.9)],
    'q2a': [('potted_plant_02', 545, 515, 1.0), ('potted_plant_04', 690, 470, 0.5)],
    'q2b': [('potted_plant_02', 305, 425, 1.0)],
    'q3': [('potted_plant_02', 605, 540, 1.0), ('potted_plant_04', 700, 300, 0.5)],
}

# quartos com piso de madeira, em pixels da planta (u0, v0, u1, v1); o resto do apartamento é porcelanato
QUARTOS = {
    'q1': [(470, 140, 830, 440), (350, 225, 600, 440)],
    'q2a': [(30, 150, 415, 455), (285, 245, 515, 555)],
    'q2b': [(460, 90, 680, 395), (560, 15, 920, 290), (680, 290, 800, 395)],
    'q3': [(265, 10, 565, 255), (10, 145, 335, 345), (145, 345, 430, 630)],
}
