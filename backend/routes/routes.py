"""
Questo file importa tutti i moduli delle routes per assicurarsi che vengano registrati
"""

# Importa tutti i moduli che definiscono route
from . import airline
from . import airplane
from . import airports
from . import city
from . import flight
from . import route
from . import extra  # Ora questo modulo è stato convertito
from . import ticket
from . import admin

# Esporta il blueprint principale
from .blueprint import routes_bp 
