from datetime import datetime

from pydantic import BaseModel

# Used for the types of assets we want to store in our database: stocks, crypto, and bullion (gold/silver).
# Bullion needs an additional attribute to store the unit of measurement (e.g. per gram, per troy ounce)

class Asset(BaseModel):
    name: str
    value: float
    date: datetime

class Commodity(Asset):
    unit: str