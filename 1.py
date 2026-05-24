def fuzzy_water_level(level):
    # Membership functions

    # LOW membership
    if level <= 30:
        low = 1
    elif 30 < level < 50:
        low = (50 - level) / 20
    else:
        low = 0

    # MEDIUM membership
    if 30 < level < 50:
        medium = (level - 30) / 20
    elif 50 <= level <= 70:
        medium = 1
    elif 70 < level < 90:
        medium = (90 - level) / 20
    else:
        medium = 0

    # HIGH membership
    if level >= 90:
        high = 1
    elif 70 < level < 90:
        high = (level - 70) / 20
    else:
        high = 0

    # Decide output based on max membership
    memberships = {
        "Low": low,
        "Medium": medium,
        "High": high
    }

    result = max(memberships, key=memberships.get)
    
    return result, memberships


# 🔹 Take input
level = float(input("Enter water level percentage (0-100): "))

# 🔹 Get result
result, values = fuzzy_water_level(level)

# 🔹 Output
print("\nFuzzy Membership Values:")
for k, v in values.items():
    print(f"{k}: {v:.2f}")

print(f"\nFinal Classification: {result}")
