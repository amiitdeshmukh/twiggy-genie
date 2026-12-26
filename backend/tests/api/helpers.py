def add(cart, dish_id="D0001", **fields):
    return cart.post("/cart/items", json={"dish_id": dish_id, **fields})


def coupon(cart, code):
    return cart.post("/cart/coupon", json={"code": code})


def checkout(client, address_id="A001"):
    return client.post("/orders", json={"address_id": address_id})
